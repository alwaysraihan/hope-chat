/**
 * Chat history that follows a person to a new phone, without the server being able to read it.
 *
 *   history key   32 random bytes, made on the person's first phone
 *   pieces        decrypted messages, sealed with that key, uploaded about 30 KB at a time
 *
 * Inside a piece: "<id>": text, "@<id>": the chat it belongs to, "~t:<chat>": that chat's disappearing timers. Older app
 * versions keep the last two as texts nobody asks for, and still find every message under its id.
 *
 * A new phone gets the history key in one of two ways:
 *   - iCloud Keychain, by itself (Apple cannot read it either);
 *   - the passphrase or recovery code (masterKey.ts), on any phone.
 *
 * Another phone signed in to the same account also uses this to catch up on what it missed.
 */
import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';
import type { MMKV } from 'react-native-mmkv';
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes } from '@noble/hashes/utils.js';

import { API_BASE_URL } from '../../config/env';
import { b64, unb64 } from './identity';
import { deleteVault, fetchVault, vaultKeyId } from './masterKey';
import { openSecureStore } from './secureStore';
import { allTimerKeys, onTimerSaved, readTimerBackup, restoreTimerBackup } from '../disappearing';
import { allPlaintextIds, cachePlaintext, forgetPlaintext, forgetPlaintextListener, onPlaintextSaved, plaintextOwner, readPlaintext, restorePlaintext } from './sessionStore';

/** Messages were restored: chats showing "can't read" text should read them again. */
export const HISTORY_RESTORED_EVENT = 'e2ee:history-restored';

/**
 * on       history is saved and a passphrase is set
 * device   saved, and iCloud Keychain carries the key; no passphrase yet
 * unset    nothing saved yet: this phone needs a passphrase first (Android)
 * locked   there is a passphrase, and this phone has not been given it
 * waiting  there is history, but its key is only on another phone
 */
export type HistoryState = 'on' | 'device' | 'unset' | 'locked' | 'waiting';

const PIECE_CHARS = 24_000;
const SYNC_DELAY_MS = 8_000;
const CATCH_UP_MS = 15_000;

type Native = { syncedKey?: (account: string, value: string) => string };
const store = (): MMKV => openSecureStore('hopechat-e2ee-history-v1');
const te = new TextEncoder();
const td = new TextDecoder();

let user = '';
let token = '';
let state: HistoryState | null = null;
let starting: Promise<void> | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let syncing: Promise<boolean> | null = null;
let lastCatchUp = 0;
/** From the server's last answer: a phone with a wrong clock must not delete messages early. */
let serverTime = 0;
const listeners = new Set<() => void>();

export const historyState = (): HistoryState | null => state;
export function onHistoryState(l: () => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}
function setState(s: HistoryState): void {
  if (s === state) return;
  state = s;
  listeners.forEach(l => l());
}

const canSave = () => state === 'on' || state === 'device';
const keyName = () => `key:${user}`;
export function historyKey(): Uint8Array | null {
  try {
    const raw = user ? store().getString(keyName()) : undefined;
    return raw ? unb64(raw) : null;
  } catch {
    return null;
  }
}
/** Names a key without revealing it, so a phone never mixes pieces or passphrases of two keys. */
export const keyIdOf = (key: Uint8Array): string => b64(sha256(new Uint8Array([...te.encode('hopechat-history-id'), ...key])).slice(0, 8));

/** iCloud Keychain: with a value, saves it unless one is there already. Returns what is stored, or "". */
function synced(value = ''): string {
  if (Platform.OS !== 'ios') return '';
  try {
    return (NativeModules.HopeChatSecure as Native | undefined)?.syncedKey?.(`history:${user}`, value) ?? '';
  } catch {
    return '';
  }
}

const auth = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token.replace(/^Bearer\s+/i, '').trim()}` });
type Page = { parts: { partId: string; blob: string }[]; cursor: string | null; more: boolean };
async function fetchPage(since: string): Promise<Page | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/e2ee/backup/parts?since=${encodeURIComponent(since)}`, { headers: auth() });
    const at = Date.parse(res.headers?.get?.('date') ?? '');
    if (at > 0) serverTime = at;
    return res.ok ? ((await res.json())?.responseObject as Page) ?? null : null;
  } catch {
    return null;
  }
}

// ── Pieces ──────────────────────────────────────────────────────────────────

const aad = (partId: string) => te.encode(`hopechat-history:${partId}`);
export function sealPiece(key: Uint8Array, partId: string, messages: Record<string, string>): string {
  const nonce = randomBytes(24);
  const ct = xchacha20poly1305(key, nonce, aad(partId)).encrypt(te.encode(JSON.stringify(messages)));
  return `${keyIdOf(key)}.${b64(nonce)}.${b64(ct)}`;
}
export function openPiece(key: Uint8Array, partId: string, blob: string): Record<string, string> | null {
  try {
    const [id, nonce, ct] = blob.split('.');
    if (id !== keyIdOf(key)) return null;
    return JSON.parse(td.decode(xchacha20poly1305(key, unb64(nonce!), aad(partId)).decrypt(unb64(ct!))));
  } catch {
    return null;
  }
}

// ── Start ───────────────────────────────────────────────────────────────────

/** Remember every message saved from now on, also while the history key is still missing. */
function watch(): void {
  const mark = (id: string) => {
    try {
      store().set(`new:${user}:${id}`, '1');
    } catch {
      return;
    }
    scheduleSync();
  };
  onPlaintextSaved(mark);
  onTimerSaved(key => mark(`${TIMER}${key}`));
}
function markEverything(): void {
  for (const id of allPlaintextIds()) store().set(`new:${user}:${id}`, '1');
  for (const key of allTimerKeys()) store().set(`new:${user}:${TIMER}${key}`, '1');
}
const TIMER = '~t:';
/** What a piece says under this id. */
const textOf = (id: string): string | null => (id.startsWith(TIMER) ? readTimerBackup(id.slice(TIMER.length)) : readPlaintext(id));

// ── Another person signs in on this phone ───────────────────────────────────

/** Whose history key this phone holds, for phones from before `accountChange` kept a note. Null when it is `me` (any of these names) or nobody. */
export function historyOwner(me: string[]): string | null {
  const owners = store().getAllKeys().filter(k => k.startsWith('key:')).map(k => k.slice(4)).filter(Boolean);
  return owners.length === 0 || owners.some(o => me.includes(o)) ? null : owners[0]!;
}
const aside = (): MMKV => openSecureStore('hopechat-e2ee-aside-v1');
/** Messages of `who` that are in no backup yet stay on the phone, locked away, until that person signs in here again. */
export function putAsideUnsaved(who: string): void {
  const mark = `new:${who}:`;
  for (const k of store().getAllKeys()) {
    if (!k.startsWith(mark)) continue;
    const id = k.slice(mark.length);
    const text = readPlaintext(id);
    if (text != null) aside().set(`${who}:${id}`, JSON.stringify([text, plaintextOwner(id)]));
  }
}
function takeBackUnsaved(): void {
  const mark = `${user}:`;
  for (const k of aside().getAllKeys()) {
    if (!k.startsWith(mark)) continue;
    const [text, chat] = JSON.parse(aside().getString(k) ?? '[]') as [string?, string?];
    if (text) cachePlaintext(k.slice(mark.length), text, { chat: chat || undefined });
    aside().remove(k);
  }
}

function adopt(key: Uint8Array): void {
  const old = store().getString(keyName());
  if (old === b64(key)) return;
  store().set(keyName(), b64(key));
  store().remove(`cursor:${user}`);
  store().remove(`piece:${user}`);
  markEverything(); // what this phone already reads belongs in this history too
}

/** Null until the server said whether this person has history or a password already: nothing may be set up before that. */
export async function knownHistoryState(apiToken: string, userId: string): Promise<HistoryState | null> {
  await startHistory(apiToken, userId);
  return state;
}

/** On sign-in and whenever the app comes to the front. Cheap when nothing changed. */
export function startHistory(apiToken: string, userId: string): Promise<void> {
  if (!apiToken || !userId || userId === 'me') return Promise.resolve();
  if (user !== userId) {
    user = userId;
    state = null;
    watch();
    try {
      takeBackUnsaved();
      if (store().getString(`index:${userId}`) !== '1') {
        store().remove(`cursor:${userId}`); // read the pieces once more, to learn which messages are in which
        store().set(`index:${userId}`, '1');
      }
    } catch {
      /* next time */
    }
  }
  token = apiToken;
  starting ??= begin()
    .catch(e => console.warn('[e2ee] history', String((e as Error)?.message ?? e)))
    .finally(() => { starting = null; });
  return starting;
}

async function begin(): Promise<void> {
  const vault = await fetchVault(token);
  if (vault === undefined) return; // no connection: try again next time
  const fromCloud = synced();
  let key = historyKey();
  if (vault) {
    // The passphrase protects one key, and that one wins.
    const wanted = vaultKeyId(vault);
    if (!key || keyIdOf(key) !== wanted) key = fromCloud && keyIdOf(unb64(fromCloud)) === wanted ? unb64(fromCloud) : null;
    if (!key) return setState('locked');
    adopt(key);
    setState('on');
  } else {
    if (fromCloud) key = unb64(fromCloud);
    if (!key) {
      const page = await fetchPage('');
      if (!page) return;
      if (page.parts.length > 0) return setState('waiting');
      key = randomBytes(32);
    }
    const kept = synced(b64(key));
    if (kept) key = unb64(kept); // another phone was first
    adopt(key);
    setState(kept ? 'device' : 'unset');
  }
  await restore();
  void syncNow();
}

/** After the passphrase was set or entered: this is the key, and history is on. */
export async function useHistoryKey(key: Uint8Array): Promise<number> {
  adopt(key);
  setState('on');
  const n = await restore();
  void syncNow();
  return n;
}
/**
 * Password and code both lost. The old backup goes, a new one begins with what this phone can read, and every other
 * phone of this person asks for the new password and then adds what it still has.
 */
export async function startOver(): Promise<boolean> {
  await starting;
  if (!user || !token || !(await deleteVault(token))) return false;
  const who = user;
  try {
    store().remove(`key:${who}`);
    store().remove(`cursor:${who}`);
    store().remove(`piece:${who}`);
    // What the old pieces held no longer matters; a message that disappeared stays gone.
    for (const k of store().getAllKeys()) if (k.startsWith(`in:${who}:`) || k === `clean:${who}`) store().remove(k);
  } catch {
    /* the new key below is adopted all the same */
  }
  state = null;
  await startHistory(token, who);
  return historyKey() != null;
}

/** The key a new passphrase should protect: the one already in use, if any. */
export const keyToProtect = (): Uint8Array => historyKey() ?? randomBytes(32);

// ── Restore ─────────────────────────────────────────────────────────────────

/** Downloads what this phone has not seen yet. Returns the number of messages added, or -1 without a connection. */
async function restore(): Promise<number> {
  const key = historyKey();
  if (!key || !canSave()) return 0;
  const who = user;
  let added = 0;
  for (;;) {
    const page = await fetchPage(store().getString(`cursor:${who}`) ?? '');
    if (user !== who) return added;
    if (!page) {
      if (added > 0) DeviceEventEmitter.emit(HISTORY_RESTORED_EVENT);
      return added || -1;
    }
    for (const p of page.parts) {
      const messages = openPiece(key, p.partId, p.blob);
      if (messages) noteContents(p.partId, messages, store().getString(`piece:${who}`)?.includes(`"${p.partId}"`) ?? false);
      for (const [id, text] of Object.entries(messages ?? {})) {
        if (typeof text !== 'string' || id[0] === '@') continue;
        if (id.startsWith(TIMER)) restoreTimerBackup(id.slice(TIMER.length), text);
        else if (isDead(id, messages![`@${id}`])) store().set(`clean:${who}`, '1');
        else if (id[0] !== '~' && restorePlaintext(id, text, messages![`@${id}`])) added += 1;
      }
      await new Promise<void>(r => setTimeout(() => r(), 0)); // keep the screen responsive
    }
    if (page.cursor) store().set(`cursor:${who}`, page.cursor);
    if (!page.more) break;
  }
  if (added > 0) DeviceEventEmitter.emit(HISTORY_RESTORED_EVENT);
  return added;
}

/** A message here cannot be read, but another phone of this person may have saved it. */
export function catchUpHistory(): void {
  if (!canSave() || Date.now() - lastCatchUp < CATCH_UP_MS) return;
  lastCatchUp = Date.now();
  // The other phone saves a few seconds after it reads.
  setTimeout(() => void restore(), 1_000);
  setTimeout(() => void restore(), SYNC_DELAY_MS + 4_000);
}

// ── Messages that disappeared ───────────────────────────────────────────────

/** Which messages a piece holds, and of which chats. `own`: this phone made it. `full`: no phone adds to it any more. */
type Contents = { ids: string[]; chats: Record<string, string>; own: boolean; full: boolean };
/** One name for a message on every phone, whichever id its text got here. */
const nameOf = (id: string, chat: string | null | undefined) => (chat && !id.includes('/') ? `${chat}/${id}` : id);
const isDead = (id: string, chat: string | null | undefined) => store().getString(`dead:${user}:${nameOf(id, chat)}`) != null;
function noteContents(partId: string, messages: Record<string, string>, own: boolean): void {
  const ids = Object.keys(messages).filter(id => id[0] !== '@');
  const size = ids.reduce((n, id) => n + messages[id]!.length + id.length + 8, 0);
  const chats: Record<string, string> = {};
  for (const id of ids) if (messages[`@${id}`]) chats[id] = messages[`@${id}`]!;
  const before = JSON.parse(store().getString(`in:${user}:${partId}`) ?? 'null') as Contents | null;
  store().set(`in:${user}:${partId}`, JSON.stringify({ ids, chats, own: own || !!before?.own, full: !!before?.full || size >= PIECE_CHARS } satisfies Contents));
}

/** This message is gone from its chat at `at`: then its text must also leave this phone and the backup. */
export function forgetAt(chat: string, messageId: string, at: number): void {
  if (!user || !chat || !messageId) return;
  try {
    const key = `gone:${user}:${chat}/${messageId}`;
    if (store().getString(key) !== String(at) && textsOf(chat, messageId).length > 0) store().set(key, String(at));
  } catch {
    /* noted again when the chat is opened */
  }
}
/** A message's text and its file links are saved side by side: "<id>", "<id>:remote", "<id>#<edit>". */
function textsOf(chat: string, messageId: string, all?: string[]): string[] {
  if (!all) return [messageId, `${messageId}:remote`, `${messageId}:url`].filter(id => readPlaintext(id, chat) != null);
  return all.filter(id => {
    const own = id.startsWith(`${chat}/`) ? id.slice(chat.length + 1) : plaintextOwner(id) === chat ? id : '';
    return own.split(/[:#]/)[0] === messageId;
  });
}

async function forgetDue(key: Uint8Array | null): Promise<void> {
  const who = user;
  const mark = `gone:${who}:`;
  const due = serverTime > 0 ? store().getAllKeys().filter(k => k.startsWith(mark) && Number(store().getString(k)) <= serverTime) : [];
  if (due.length > 0) {
    const all = allPlaintextIds();
    for (const k of due) {
      const [chat, messageId] = k.slice(mark.length).split('/') as [string, string];
      const ids = textsOf(chat, messageId, all);
      for (const id of ids) {
        store().set(`dead:${who}:${nameOf(id, plaintextOwner(id))}`, '1'); // an old piece must not bring it back
        store().remove(`new:${who}:${id}`);
      }
      forgetPlaintext(ids);
      store().set(`clean:${who}`, '1');
      store().remove(k);
    }
  }
  if (!key || !canSave() || store().getString(`clean:${who}`) == null) return;
  // Send the pieces it was in again without it. A piece another phone may still be adding to is left to that phone, and
  // one with a message this phone cannot read is left whole: nothing else may get lost here.
  const inMark = `in:${who}:`;
  for (const k of store().getAllKeys().filter(n => n.startsWith(inMark))) {
    const piece = JSON.parse(store().getString(k) ?? 'null') as Contents | null;
    const dead = piece?.ids.filter(id => isDead(id, piece.chats[id])) ?? [];
    if (!piece || dead.length === 0 || !(piece.own || piece.full)) continue;
    const kept = piece.ids.filter(id => !dead.includes(id));
    const messages = withChats(kept, piece.chats);
    if (kept.some(id => messages[id] == null)) continue;
    const partId = k.slice(inMark.length);
    if (!(await sendPiece(key, partId, messages)) || user !== who) return;
    store().set(k, JSON.stringify({ ...piece, ids: kept }));
  }
  store().remove(`clean:${who}`);
}

function withChats(ids: string[], chats: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of ids) {
    const chat = id[0] === '~' ? null : chats[id] ?? plaintextOwner(id);
    const text = chat ? readPlaintext(id, chat) : textOf(id);
    if (text == null) continue;
    out[id] = text;
    if (chat) out[`@${id}`] = chat;
  }
  return out;
}
async function sendPiece(key: Uint8Array, partId: string, messages: Record<string, string>): Promise<boolean> {
  const res = await fetch(`${API_BASE_URL}/api/v1/e2ee/backup/parts/${partId}`, {
    method: 'PUT', headers: auth(), body: JSON.stringify({ blob: sealPiece(key, partId, messages) }),
  });
  return res.ok;
}

// ── Save ────────────────────────────────────────────────────────────────────

function scheduleSync(): void {
  if (syncTimer || !canSave()) return;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void syncNow();
  }, SYNC_DELAY_MS);
}

/** Upload messages not saved yet. Also called when the app goes to the background. */
export function syncNow(): Promise<boolean> {
  syncing ??= upload().catch(() => false).finally(() => { syncing = null; });
  return syncing;
}

async function upload(): Promise<boolean> {
  const key = historyKey();
  await forgetDue(key);
  if (!key || !canSave()) return false;
  const who = user;
  const mark = `new:${who}:`;
  let waiting = store().getAllKeys().filter(k => k.startsWith(mark)).map(k => k.slice(mark.length));
  // The open piece is sent again with more in it until it is full; then a new one begins.
  let piece: { id: string; ids: string[] } = JSON.parse(store().getString(`piece:${who}`) ?? 'null') ?? newPiece();
  while (waiting.length > 0) {
    const ids = new Set<string>();
    let size = 0;
    const put = (id: string) => {
      const text = textOf(id);
      if (text == null) return;
      ids.add(id);
      size += text.length + id.length + 8;
    };
    piece.ids.forEach(put);
    const batch: string[] = [];
    while (waiting.length > batch.length && size < PIECE_CHARS) {
      const id = waiting[batch.length]!;
      batch.push(id);
      if (!piece.ids.includes(id)) put(id);
    }
    const messages = withChats([...ids]);
    if (!(await sendPiece(key, piece.id, messages)) || user !== who) return false;
    noteContents(piece.id, messages, true);
    for (const id of batch) store().remove(mark + id);
    waiting = waiting.slice(batch.length);
    piece = size >= PIECE_CHARS ? newPiece() : { id: piece.id, ids: [...ids] };
    store().set(`piece:${who}`, JSON.stringify(piece));
    await new Promise<void>(r => setTimeout(() => r(), 0));
  }
  return true;
}
const newPiece = () => ({ id: b64(randomBytes(12)).replace(/\+/g, '-').replace(/\//g, '_'), ids: [] as string[] });

/** Before sign-out wipes this phone: saves what is left, and says how many encrypted messages would be lost. */
export async function unsavedAfterLastTry(): Promise<number> {
  await Promise.race([syncNow().then(() => syncNow()), new Promise<void>(r => setTimeout(() => r(), 5_000))]);
  try {
    const mark = `new:${user}:`;
    return user ? store().getAllKeys().filter(k => k.startsWith(mark) && readPlaintext(k.slice(mark.length)) != null).length : 0;
  } catch {
    return 0;
  }
}

/** Sign-out: nothing of this person stays on the phone. iCloud Keychain keeps the key for the next sign-in. */
export function clearHistory(): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = null;
  forgetPlaintextListener();
  onTimerSaved(null);
  user = '';
  token = '';
  state = null;
  lastCatchUp = 0;
  serverTime = 0;
  try {
    store().clearAll();
  } catch {
    /* best-effort */
  }
  listeners.forEach(l => l());
}

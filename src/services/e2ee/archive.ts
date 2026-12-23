/**
 * Chat history that follows a person to a new phone, without the server being able to read it.
 *
 *   history key   32 random bytes, made on the person's first phone
 *   pieces        decrypted messages, sealed with that key, uploaded about 30 KB at a time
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
import { fetchVault, vaultKeyId } from './masterKey';
import { openSecureStore } from './secureStore';
import { allPlaintextIds, forgetPlaintextListener, onPlaintextSaved, readPlaintext, restorePlaintext } from './sessionStore';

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
  onPlaintextSaved(id => {
    try {
      store().set(`new:${user}:${id}`, '1');
    } catch {
      return;
    }
    scheduleSync();
  });
}
function markEverything(): void {
  for (const id of allPlaintextIds()) store().set(`new:${user}:${id}`, '1');
}

function adopt(key: Uint8Array): void {
  const old = store().getString(keyName());
  if (old === b64(key)) return;
  store().set(keyName(), b64(key));
  store().remove(`cursor:${user}`);
  store().remove(`piece:${user}`);
  markEverything(); // what this phone already reads belongs in this history too
}

/** On sign-in and whenever the app comes to the front. Cheap when nothing changed. */
export function startHistory(apiToken: string, userId: string): Promise<void> {
  if (!apiToken || !userId || userId === 'me') return Promise.resolve();
  if (user !== userId) {
    user = userId;
    state = null;
    watch();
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
      for (const [id, text] of Object.entries(messages ?? {})) {
        if (typeof text === 'string' && readPlaintext(id) == null) {
          restorePlaintext(id, text);
          added += 1;
        }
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
  if (!key || !canSave()) return false;
  const who = user;
  const mark = `new:${who}:`;
  let waiting = store().getAllKeys().filter(k => k.startsWith(mark)).map(k => k.slice(mark.length));
  // The open piece is sent again with more in it until it is full; then a new one begins.
  let piece: { id: string; ids: string[] } = JSON.parse(store().getString(`piece:${who}`) ?? 'null') ?? newPiece();
  while (waiting.length > 0) {
    const messages: Record<string, string> = {};
    let size = 0;
    const put = (id: string) => {
      const text = readPlaintext(id);
      if (text == null) return;
      messages[id] = text;
      size += text.length + id.length + 8;
    };
    piece.ids.forEach(put);
    const batch: string[] = [];
    while (waiting.length > batch.length && size < PIECE_CHARS) {
      const id = waiting[batch.length]!;
      batch.push(id);
      if (!piece.ids.includes(id)) put(id);
    }
    const res = await fetch(`${API_BASE_URL}/api/v1/e2ee/backup/parts/${piece.id}`, {
      method: 'PUT', headers: auth(), body: JSON.stringify({ blob: sealPiece(key, piece.id, messages) }),
    });
    if (!res.ok || user !== who) return false;
    for (const id of batch) store().remove(mark + id);
    waiting = waiting.slice(batch.length);
    piece = size >= PIECE_CHARS ? newPiece() : { id: piece.id, ids: Object.keys(messages) };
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
  user = '';
  token = '';
  state = null;
  lastCatchUp = 0;
  try {
    store().clearAll();
  } catch {
    /* best-effort */
  }
  listeners.forEach(l => l());
}

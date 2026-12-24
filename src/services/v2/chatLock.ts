import { useSyncExternalStore } from 'react';
import { NativeModules, Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import * as Keychain from 'react-native-keychain';
import { hmac } from '@noble/hashes/hmac.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { API_BASE_URL } from '../../config/env';
import { V2_MOCKS_ENABLED } from './mockFlag';
import { enc, v2Request } from './v2Http';

/**
 * HopeChat 2.0 chat lock and hidden chats. A SCREEN LOCK, not extra
 * encryption (backend guide section 13). Per-chat locks, the hidden list and the secret
 * code live in MMKV instance 'hc-privacy'. Passcodes are never stored: only a salted
 * PBKDF2-SHA256 hash, kept in the device keychain (service 'hc-chatlock-hash'); an older hash in MMKV is
 * moved there on first load. Face ID / fingerprint unlock reads back a random token stored in the keychain
 * with biometric access control.
 *
 * Per-chat locks sync between the user's devices (/api/v2/hopechat/chat-locks): the server keeps
 * which chats are locked and a bcrypt hash of each passcode, never returned to clients. The local
 * PBKDF2 hash stays as the offline verifier; a device that has none yet checks with the server.
 * Hidden chats and the secret code stay on this device only.
 */

/* ───────── Pure logic (unit tested) ───────── */

export const PASSCODE_MIN = 4;
export const PASSCODE_MAX = 6;
export const SECRET_MIN = 4;
export const TRIES_PER_BURST = 5;
/** Pause after 5, 10, 15... wrong tries: 30 s, then 1 min, then 5 min (and 5 min after that). */
export const PAUSE_SECONDS = [30, 60, 300];
const PBKDF2_ROUNDS = 15000;

export type Attempts = { fails: number; until: number };
export const NO_ATTEMPTS: Attempts = { fails: 0, until: 0 };

export function pauseSecondsForFails(fails: number): number {
  if (fails <= 0 || fails % TRIES_PER_BURST !== 0) return 0;
  return PAUSE_SECONDS[Math.min(fails / TRIES_PER_BURST - 1, PAUSE_SECONDS.length - 1)];
}
export function registerFailure(a: Attempts, now: number): Attempts {
  const fails = a.fails + 1;
  const pause = pauseSecondsForFails(fails);
  return { fails, until: pause > 0 ? now + pause * 1000 : a.until };
}
export function cooldownRemainingMs(a: Attempts, now: number): number {
  return Math.max(0, a.until - now);
}
/** Tries left before the next pause. */
export function triesLeft(a: Attempts): number {
  return TRIES_PER_BURST - (a.fails % TRIES_PER_BURST);
}
/** "0:30" style clock for the pause screen. */
export function formatCountdown(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function isValidPasscode(code: string): boolean {
  return /^\d+$/.test(code) && code.length >= PASSCODE_MIN && code.length <= PASSCODE_MAX;
}
/** Passcodes that are too easy to guess: all the same digit, or a straight run. */
export function isWeakPasscode(code: string): boolean {
  if (/^(\d)\1+$/.test(code)) return true;
  return '0123456789'.includes(code) || '9876543210'.includes(code);
}

export type Secret = { salt: string; hash: string };
export function hashSecret(code: string, saltHex?: string): Secret {
  const salt = saltHex ?? bytesToHex(randomBytes(16));
  const hash = bytesToHex(pbkdf2(sha256, utf8ToBytes(code), utf8ToBytes(salt), { c: PBKDF2_ROUNDS, dkLen: 32 }));
  return { salt, hash };
}
function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export function verifySecret(code: string, s: Secret): boolean {
  return sameHash(hashSecret(code, s.salt).hash, s.hash);
}

/** Rounds between breaks: small enough that touches and frames keep flowing on a slow phone. */
const YIELD_EVERY = 500;
/**
 * Same result as hashSecret (PBKDF2-SHA256, one 32-byte block), but it gives the JS thread back
 * while it works. noble's pbkdf2Async only yields to microtasks, which still blocks React Native.
 */
export async function hashSecretAsync(code: string, saltHex?: string): Promise<Secret> {
  const salt = saltHex ?? bytesToHex(randomBytes(16));
  const mac = hmac.create(sha256, utf8ToBytes(code));
  let u = mac.clone().update(utf8ToBytes(salt)).update(new Uint8Array([0, 0, 0, 1])).digest();
  const out = u.slice();
  for (let i = 1; i < PBKDF2_ROUNDS; i++) {
    u = mac.clone().update(u).digest();
    for (let j = 0; j < out.length; j++) out[j] ^= u[j];
    if (i % YIELD_EVERY === 0) await new Promise<void>(r => setTimeout(r, 0));
  }
  return { salt, hash: bytesToHex(out) };
}
export async function verifySecretAsync(code: string, s: Secret): Promise<boolean> {
  return sameHash((await hashSecretAsync(code, s.salt)).hash, s.hash);
}

/* ───────── Storage ───────── */

export type KV = { getString(k: string): string | undefined; set(k: string, v: string): void; remove(k: string): unknown };
let kv: KV | null = null;
function store(): KV {
  if (!kv) {
    kv = createMMKV({ id: 'hc-privacy' }) as unknown as KV;
    secretsReady = loadSecrets();
  }
  return kv;
}
/** Tests only. */
export function __setStoreForTests(s: KV | null): void {
  kv = s;
  secretCache.clear();
  sessions.clear();
  attemptsMem.clear();
  removedAt.clear();
  publishing = Promise.resolve();
  owner = '';
  syncing = null;
  secretsReady = Promise.resolve();
  emit();
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = store().getString(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, v: unknown): void {
  store().set(key, JSON.stringify(v));
  emit();
}

const listeners = new Set<() => void>();
let version = 0;
function emit() {
  version++;
  listeners.forEach(l => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
/** Re-renders the caller whenever a lock, hidden flag or setting changes. */
export function usePrivacyVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => version);
}

/* ───────── Chat locks ───────── */

/** Seconds a chat stays open after an unlock. -1 = until you leave Chats (call lockAllSessions). */
export type AutoLock = 60 | 300 | 900 | -1;
export const AUTO_LOCK_OPTIONS: { value: AutoLock; label: string }[] = [
  { value: 60, label: 'After 1 minute' },
  { value: 300, label: 'After 5 minutes' },
  { value: 900, label: 'After 15 minutes' },
  { value: -1, label: 'When I leave Chats' },
];

export type ChatLockRecord = Secret & {
  len: number;
  since: number;
  autoLock: AutoLock;
  showInList: boolean;
  biometric?: boolean;
  /** Server passcode version the local hash belongs to (0 or missing = none on the server). */
  version?: number;
  /** The server knows this lock. */
  synced?: boolean;
  /** The server has a passcode for it. */
  passcodeSet?: boolean;
  /** Set here but not uploaded yet (offline, or made before sync). Sent after the next correct entry. */
  pending?: boolean;
  /** Auto-lock or list setting changed while the server could not be told. */
  settingsDirty?: boolean;
  /** Local time of the last change, so an older server reply never undoes it. */
  touched?: number;
};
type LockMap = Record<string, ChatLockRecord>;
const K_LOCKS = 'locks_v1';

/* Lock and hidden state is keyed "v1:<id>" or "v2:<id>": v1 and v2 chat ids collide. Every function
 * here also takes a bare id, which is ambiguous and therefore means both. */
const SCOPED = /^v[12]:/;
export type LockableChat = { id: string | number; isV1Chat?: boolean; isGroup?: boolean };
/** The key for one chat. Groups are v2. A row that doesn't say which system it is gives the bare id. */
export function lockKeyOf(chat: LockableChat): string {
  const id = String(chat.id);
  if (chat.isGroup) return `v2:${id}`;
  if (chat.isV1Chat === undefined) return id;
  return `${chat.isV1Chat ? 'v1' : 'v2'}:${id}`;
}
export const keysFor = (key: string | number): string[] => (SCOPED.test(String(key)) ? [String(key)] : [`v1:${key}`, `v2:${key}`]);
export const rawChatId = (key: string | number): string => String(key).replace(SCOPED, '');
/** For screens that only know an id: scoped when the list has exactly one kind of chat with it. */
export function lockKeyForId(id: string | number, chats: LockableChat[]): string {
  const found = new Set(chats.filter(c => String(c.id) === String(id)).map(lockKeyOf));
  return found.size === 1 ? [...found][0] : String(id);
}
export function findChat<C extends LockableChat>(chats: C[], key: string | number): C | undefined {
  const keys = keysFor(key);
  return chats.find(c => keysFor(lockKeyOf(c)).some(k => keys.includes(k)));
}

/** Locks saved by bare id become a v1 and a v2 lock: both stay locked, and both upload again. */
function locks(): LockMap {
  const map = readJson<LockMap>(K_LOCKS, {});
  const bare = Object.keys(map).filter(k => !SCOPED.test(k));
  if (!bare.length) return map;
  for (const id of bare) {
    const old = map[id];
    delete map[id];
    const tries = store().getString(attemptKey(id));
    const secret = secretCache.get(chatKey(id));
    for (const key of keysFor(id)) {
      map[key] ??= { ...old, synced: false, passcodeSet: false, version: 0, pending: true };
      if (tries) store().set(attemptKey(key), tries);
      if (secret) secretCache.set(chatKey(key), secret);
    }
    secretCache.delete(chatKey(id));
    store().remove(attemptKey(id));
  }
  store().set(K_LOCKS, JSON.stringify(map)); // no emit: this can run during a render
  return map;
}
const lockedKeys = (key: string | number): string[] => {
  const all = locks();
  return keysFor(key).filter(k => !!all[k]);
};
/** The lock the next passcode is for: the first one still closed. */
const activeKey = (key: string | number): string => {
  const found = lockedKeys(key);
  return found.find(k => !isOpen(k)) ?? found[0] ?? keysFor(key)[0];
};
export function getChatLock(chatId: string): ChatLockRecord | null {
  const key = activeKey(chatId);
  const rec = locks()[key];
  if (!rec) return null;
  const sec = secretCache.get(chatKey(key));
  return sec ? { ...rec, ...sec } : rec; // hash and salt come from the keychain cache once loaded
}
export function isChatLocked(chatId: string | number | null | undefined): boolean {
  return chatId != null && lockedKeys(chatId).length > 0;
}
export function lockedChatIds(): string[] {
  return Object.keys(locks());
}
export const lockedChatCount = (): number => new Set(lockedChatIds().map(rawChatId)).size;
/** Locked chats can opt out of the main list (they then only show in the Locked chats folder). */
export function isChatInMainList(chatId: string): boolean {
  const all = locks();
  return keysFor(chatId).every(k => !all[k] || all[k].showInList);
}
function storeChatLock(id: string, len: number, secret: Secret, prev?: Partial<ChatLockRecord>): void {
  const old = locks()[id];
  secretCache.set(chatKey(id), secret);
  const rec: ChatLockRecord = {
    ...secret,
    biometric: prev?.biometric ?? false,
    len,
    since: prev?.since ?? Date.now(),
    autoLock: prev?.autoLock ?? 60,
    showInList: prev?.showInList ?? true,
    version: old?.version ?? 0,
    synced: old?.synced ?? false,
    passcodeSet: old?.passcodeSet ?? false,
    pending: true,
    touched: Date.now(),
  };
  removedAt.delete(id);
  forgetRemoval(id);
  writeJson(K_LOCKS, { ...locks(), [id]: rec });
  sessions.set(id, Date.now()); // the person who just set it is already inside
  void persistSecrets();
}
export function setChatLock(chatId: string, code: string, prev?: Partial<ChatLockRecord>): void {
  const secret = hashSecret(code);
  for (const key of keysFor(chatId)) {
    storeChatLock(key, code.length, secret, prev);
    void pushPasscode(key, code);
  }
}
/** setChatLock without freezing the screen. Resolves once saved here; the upload runs on its own. */
export async function setChatLockAsync(chatId: string, code: string, prev?: Partial<ChatLockRecord>): Promise<void> {
  const secret = await hashSecretAsync(code);
  for (const key of keysFor(chatId)) {
    storeChatLock(key, code.length, secret, prev);
    void pushPasscode(key, code);
  }
}
function patchRecord(key: string, patch: Partial<ChatLockRecord>): void {
  const all = locks();
  if (all[key]) writeJson(K_LOCKS, { ...all, [key]: { ...all[key], ...patch } });
}
export function updateChatLock(chatId: string, patch: Partial<Pick<ChatLockRecord, 'autoLock' | 'showInList' | 'biometric'>>): void {
  const shared = patch.autoLock !== undefined || patch.showInList !== undefined;
  for (const key of lockedKeys(chatId)) {
    patchRecord(key, shared ? { ...patch, settingsDirty: true, touched: Date.now() } : patch);
    if (shared) void pushSettings(key);
  }
}
/** Removes the lock here and, through the server, on the user's other devices. Messages are untouched. */
export function removeChatLock(chatId: string): void {
  for (const key of keysFor(chatId)) {
    dropLocal(key);
    if (!owner) continue;
    removedAt.set(key, Date.now());
    // Kept until the server confirms, so an offline removal is not undone by the next sync.
    writeJson(K_REMOVED, [...new Set([...removedIds(), key])]);
    void pushRemoval(key);
  }
}
export function removeAllChatLocks(): void {
  lockedChatIds().forEach(removeChatLock);
}
/** Forgets one lock on this device only. */
function dropLocal(key: string): void {
  const all = { ...locks() };
  delete all[key];
  sessions.delete(key);
  store().remove(attemptKey(key));
  attemptsMem.delete(key);
  secretCache.delete(chatKey(key));
  writeJson(K_LOCKS, all);
  void disableBiometric(key);
  void persistSecrets();
}

/* Unlock sessions live in memory only: a restart locks everything again. */
const sessions = new Map<string, number>();
const isOpen = (key: string, now = Date.now()): boolean => {
  const rec = locks()[key];
  if (!rec) return true;
  const at = sessions.get(key);
  if (at == null) return false;
  return rec.autoLock === -1 ? true : now - at < rec.autoLock * 1000;
};
export function isChatUnlocked(chatId: string, now = Date.now()): boolean {
  return keysFor(chatId).every(k => isOpen(k, now));
}
export function lockAllSessions(): void {
  sessions.clear();
  emit();
}
/** Closes the chats set to "When I leave Chats": called on another tab or when the app goes to the background. */
export function lockLeaveChatsSessions(): void {
  const all = locks();
  let changed = false;
  for (const key of [...sessions.keys()]) {
    if (all[key]?.autoLock !== -1) continue;
    sessions.delete(key);
    changed = true;
  }
  if (changed) emit();
}

const attemptKey = (id: string | number) => `attempts_${id}`;
const attemptsMem = new Map<string, Attempts>();
const attemptsOf = (key: string): Attempts => attemptsMem.get(key) ?? readJson<Attempts>(attemptKey(key), NO_ATTEMPTS);
export function getAttempts(chatId: string): Attempts {
  return attemptsOf(activeKey(chatId));
}
function putAttempts(key: string, a: Attempts) {
  attemptsMem.set(key, a);
  store().set(attemptKey(key), JSON.stringify(a));
}
/** Opens one lock and, for a bare id, any sibling that has the very same passcode hash. */
function openLocks(chatId: string, key: string, now: number): string[] {
  const hashOf = (k: string) => secretCache.get(chatKey(k))?.hash || locks()[k]?.hash || '';
  const hash = hashOf(key);
  const opened = [key, ...lockedKeys(chatId).filter(k => k !== key && !!hash && hashOf(k) === hash)];
  for (const k of opened) {
    putAttempts(k, NO_ATTEMPTS);
    sessions.set(k, now);
  }
  emit();
  return opened;
}

export type UnlockResult =
  | { ok: true }
  | { ok: false; paused: boolean; remainingMs: number; triesLeft: number };

/** Checks a passcode, keeps the wrong-try counter (survives restarts) and the pause. */
export function attemptUnlock(chatId: string, code: string, now = Date.now()): UnlockResult {
  const key = activeKey(chatId);
  const lock = getChatLock(key);
  const a = getAttempts(key);
  const remaining = cooldownRemainingMs(a, now);
  if (remaining > 0) return { ok: false, paused: true, remainingMs: remaining, triesLeft: 0 };
  if (lock && !lock.hash) return { ok: false, paused: false, remainingMs: 0, triesLeft: triesLeft(a) }; // keychain not read yet: not a wrong try
  if (lock && verifySecret(code, lock)) {
    openLocks(chatId, key, now);
    return { ok: true };
  }
  const next = registerFailure(a, now);
  putAttempts(key, next);
  const left = cooldownRemainingMs(next, now);
  return { ok: false, paused: left > 0, remainingMs: left, triesLeft: left > 0 ? 0 : triesLeft(next) };
}
export type AsyncUnlockResult =
  | { ok: true }
  | {
      ok: false;
      paused: boolean;
      remainingMs: number;
      triesLeft: number;
      /** Why the code could not be checked at all. Not counted as a wrong try.
       *  'reset': the server can't verify this passcode any more, so reset it with the account password. */
      reason?: 'offline' | 'unset' | 'limited' | 'unavailable' | 'reset';
    };

/**
 * The unlock the screen uses. Checks against the local hash when there is one (works offline),
 * otherwise against the server, then keeps a local hash for next time.
 */
export async function attemptUnlockAsync(chatId: string, code: string): Promise<AsyncUnlockResult> {
  store();
  await secretsReady;
  const id = activeKey(chatId);
  const a = getAttempts(id);
  const wait = cooldownRemainingMs(a, Date.now());
  if (wait > 0) return { ok: false, paused: true, remainingMs: wait, triesLeft: 0 };
  const lock = getChatLock(id);
  if (!lock) return { ok: true };
  const open = (): AsyncUnlockResult => {
    for (const k of openLocks(chatId, id, Date.now())) {
      const rec = locks()[k];
      if (rec?.pending) void pushPasscode(k, code, rec.version ?? 0);
    }
    return { ok: true };
  };
  const wrong = (next: Attempts): AsyncUnlockResult => {
    putAttempts(id, next);
    const left = cooldownRemainingMs(next, Date.now());
    return { ok: false, paused: left > 0, remainingMs: left, triesLeft: left > 0 ? 0 : triesLeft(next) };
  };
  const notChecked = (reason: 'offline' | 'unset' | 'limited' | 'unavailable' | 'reset'): AsyncUnlockResult =>
    ({ ok: false, paused: false, remainingMs: 0, triesLeft: triesLeft(a), reason });

  if (lock.hash) {
    if (!(await verifySecretAsync(code, lock))) return wrong(registerFailure(getAttempts(id), Date.now()));
    return open();
  }
  if (!lock.passcodeSet) return notChecked(lock.synced ? 'unset' : 'unavailable');
  const res = await v2Request('POST', `${BASE}/${enc(id)}/verify`, { passcode: code });
  if (res.status === 429) return notChecked('limited');
  if (res.status === 409 && res.errorBody?.reason === 'PASSCODE_RESET_REQUIRED') return notChecked('reset');
  if (!res.ok || !res.data) return notChecked('offline');
  if (!res.data.valid) {
    const ms = Number(res.data.retryAfterMs) || 0;
    return wrong({ fails: Number(res.data.fails) || a.fails + 1, until: ms > 0 ? Date.now() + ms : 0 });
  }
  const secret = await hashSecretAsync(code);
  if (locks()[id]) {
    secretCache.set(chatKey(id), secret);
    patchRecord(id, { ...secret, version: Number(res.data.version) || lock.version, len: code.length });
    void persistSecrets();
  }
  return open();
}
/** Opens the chat after a successful Face ID / fingerprint check. Clears the wrong-try counter. */
export function unlockWithBiometric(chatId: string, now = Date.now()): void {
  openLocks(chatId, activeKey(chatId), now);
}
/** For the Change passcode step: same check, no session side effect beyond what unlock does. */
export const checkPasscode = attemptUnlock;

/* ───────── Hidden chats and secret code ───────── */

const K_HIDDEN = 'hidden_v1';
const K_SECRET = 'secret_v1';
const K_SECRET_SET = 'secret_set_v1'; // marker kept in MMKV once the hash itself lives in the keychain
const K_HSET = 'hidden_settings_v1';

export function hiddenChatIds(): string[] {
  const ids = readJson<string[]>(K_HIDDEN, []);
  if (ids.every(i => SCOPED.test(i))) return ids;
  const next = [...new Set(ids.flatMap(keysFor))]; // older builds saved bare ids: hide both
  store().set(K_HIDDEN, JSON.stringify(next));
  return next;
}
export function isChatHidden(chatId: string | number | null | undefined): boolean {
  if (chatId == null) return false;
  const ids = hiddenChatIds();
  return keysFor(chatId).some(k => ids.includes(k));
}
export function hideChat(chatId: string): void {
  if (keysFor(chatId).some(k => !hiddenChatIds().includes(k))) writeJson(K_HIDDEN, [...new Set([...hiddenChatIds(), ...keysFor(chatId)])]);
}
export function unhideChat(chatId: string): void {
  const gone = keysFor(chatId);
  writeJson(K_HIDDEN, hiddenChatIds().filter(i => !gone.includes(i)));
}
/** Every chat whose notifications must say nothing: locked or hidden. */
export const privateChatKeys = (): string[] => [...new Set([...lockedChatIds(), ...hiddenChatIds()])];
const readSecretCode = (): Secret | null => secretCache.get(CODE_KEY) ?? readJson<Secret | null>(K_SECRET, null);
export function hasSecretCode(): boolean {
  return !!readSecretCode() || readJson<boolean>(K_SECRET_SET, false);
}
export function setSecretCode(code: string): void {
  saveSecretCode(hashSecret(code));
}
/** setSecretCode without freezing the screen. */
export async function setSecretCodeAsync(code: string): Promise<void> {
  saveSecretCode(await hashSecretAsync(code));
}
function saveSecretCode(secret: Secret): void {
  secretCache.set(CODE_KEY, secret);
  writeJson(K_SECRET, secret);
  void persistSecrets();
}
/** Forgot-code reset: the code goes and hidden chats return to the list. Nothing is deleted. */
export function clearSecretCodeAndUnhideAll(): void {
  store().remove(K_SECRET);
  store().remove(K_SECRET_SET);
  secretCache.delete(CODE_KEY);
  void disableBiometric(HIDDEN_BIO_KEY);
  writeJson(K_HIDDEN, []);
  void persistSecrets();
}
export function verifySecretCode(code: string): boolean {
  const s = readSecretCode();
  return !!s && verifySecret(code, s);
}
export async function verifySecretCodeAsync(code: string): Promise<boolean> {
  const s = readSecretCode();
  return !!s && verifySecretAsync(code, s);
}
/** Search box helper: true when what was typed is exactly the secret code. Never stored. */
export function matchesSecretCode(query: string): boolean {
  const q = query.trim();
  if (q.length < SECRET_MIN || q.length > 64 || !hasSecretCode()) return false;
  return verifySecretCode(q);
}

export type HiddenSettings = { shake: boolean; sensitivity: 'gentle' | 'medium' | 'firm'; autoHideSec: number; faceId: boolean; remind: boolean };
export const DEFAULT_HIDDEN_SETTINGS: HiddenSettings = { shake: true, sensitivity: 'medium', autoHideSec: 30, faceId: false, remind: false };
export const AUTO_HIDE_OPTIONS: { value: number; label: string; hint?: string }[] = [
  { value: 15, label: 'After 15 seconds' },
  { value: 30, label: 'After 30 seconds', hint: 'Recommended' },
  { value: 60, label: 'After 1 minute' },
  { value: 0, label: 'When I leave Chats' },
];
export function getHiddenSettings(): HiddenSettings {
  return { ...DEFAULT_HIDDEN_SETTINGS, ...readJson<Partial<HiddenSettings>>(K_HSET, {}) };
}
export function updateHiddenSettings(patch: Partial<HiddenSettings>): void {
  writeJson(K_HSET, { ...getHiddenSettings(), ...patch });
}

/* ───────── Capabilities ───────── */

/* ───────── Keychain: passcode hashes ───────── */

const HASH_SERVICE = 'hc-chatlock-hash';
const BIO_SERVICE = 'hc-chatlock';
const CODE_KEY = 'code';
// Scoped by account once one is known: two accounts on one phone can share a chat id.
const chatKey = (id: string | number) => (owner ? `chat:${owner}:${id}` : `chat:${id}`);
/** Pass this as the key for the hidden-chats Face ID shortcut. */
export const HIDDEN_BIO_KEY = 'hidden';
const secretCache = new Map<string, Secret>();

/** Writes every hash to the keychain, then drops the copies from MMKV. If the keychain write fails the MMKV copy stays. */
async function persistSecrets(): Promise<void> {
  try {
    const blob: Record<string, Secret> = {};
    secretCache.forEach((v, k) => { blob[k] = v; });
    if (Object.keys(blob).length === 0) await Keychain.resetGenericPassword({ service: HASH_SERVICE });
    else await Keychain.setGenericPassword('hash', JSON.stringify(blob), { service: HASH_SERVICE, accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    const all = { ...locks() };
    for (const id of Object.keys(all)) {
      if (secretCache.has(chatKey(id))) all[id] = { ...all[id], hash: '', salt: '' };
    }
    store().set(K_LOCKS, JSON.stringify(all));
    if (secretCache.has(CODE_KEY)) {
      store().remove(K_SECRET);
      store().set(K_SECRET_SET, 'true');
    }
  } catch {
    /* keychain unavailable: hashes stay where they were */
  }
}
let secretsLoaded = false;
/** Reads hashes from the keychain, migrating any that still sit in MMKV. Runs once, on first use of the store. */
async function loadSecrets(): Promise<void> {
  if (secretsLoaded) return;
  secretsLoaded = true;
  try {
    const got = await Keychain.getGenericPassword({ service: HASH_SERVICE });
    if (got) {
      const blob = JSON.parse(got.password) as Record<string, Secret>;
      Object.entries(blob).forEach(([k, v]) => secretCache.set(k, v));
    }
    // Hashes saved under a bare chat id ("chat:5", "chat:<user>:5") move to both systems.
    for (const [k, v] of [...secretCache]) {
      const m = /^chat:(?:([^:]+):)?([^:]+)$/.exec(k);
      if (!m || m[1] === 'v1' || m[1] === 'v2') continue;
      const prefix = m[1] ? `chat:${m[1]}:` : 'chat:';
      for (const key of keysFor(m[2])) if (!secretCache.has(prefix + key)) secretCache.set(prefix + key, v);
      secretCache.delete(k);
    }
    const all = locks();
    for (const [id, rec] of Object.entries(all)) {
      if (!secretCache.has(chatKey(id)) && rec.hash) secretCache.set(chatKey(id), { salt: rec.salt, hash: rec.hash });
    }
    const legacy = readJson<Secret | null>(K_SECRET, null);
    if (!secretCache.has(CODE_KEY) && legacy) secretCache.set(CODE_KEY, legacy);
    await persistSecrets();
    emit();
  } catch {
    /* keep reading MMKV */
  }
}
/** Tests only. */
export const __loadSecretsForTests = async (): Promise<void> => { secretsLoaded = false; await loadSecrets(); };

/* ───────── Face ID / fingerprint ───────── */

/** Which biometric this device offers, or null. */
export async function biometryKind(): Promise<'face' | 'touch' | 'other' | null> {
  try {
    const t = await Keychain.getSupportedBiometryType();
    if (!t) return null;
    if (t === Keychain.BIOMETRY_TYPE.FACE_ID || t === Keychain.BIOMETRY_TYPE.FACE) return 'face';
    if (t === Keychain.BIOMETRY_TYPE.TOUCH_ID || t === Keychain.BIOMETRY_TYPE.FINGERPRINT) return 'touch';
    return 'other';
  } catch {
    return null;
  }
}
export const biometricsAvailable = async (): Promise<boolean> => (await biometryKind()) != null;

/**
 * Android, chat locks only: the phone's own window, which also accepts face unlock with a normal camera.
 * The keychain takes "strong" biometrics only, so that face unlock was refused. Hidden chats stay strict.
 */
type PhoneBiometric = { isAvailable(): Promise<boolean>; authenticate(title: string, cancel: string): Promise<boolean> };
const phoneBio = (): PhoneBiometric | null =>
  Platform.OS === 'android' ? ((NativeModules.HopeChatBiometric as PhoneBiometric | undefined) ?? null) : null;
const phoneBioReady = async (): Promise<boolean> => {
  try {
    return (await phoneBio()?.isAvailable()) === true;
  } catch {
    return false;
  }
};
/** What a chat lock can use: 'phone' is the Android window above. */
export async function chatBiometryKind(): Promise<Awaited<ReturnType<typeof biometryKind>> | 'phone'> {
  return (await phoneBioReady()) ? 'phone' : biometryKind();
}
/** Locks turned on with that window. Older ones keep their fingerprint token until they are turned on again. */
const K_PHONE_BIO = 'phone_bio_v1';
const phoneBioKeys = (): string[] => readJson<string[]>(K_PHONE_BIO, []);

export const BIOMETRIC_UNAVAILABLE_TEXT = Platform.OS === 'android'
  ? "No fingerprint or face that apps can use. Add a fingerprint in your phone's settings. Some phones keep face unlock for the lock screen only."
  : "Set up Face ID or Touch ID in your phone's settings first.";
export const CAMERA_FACE_TEXT = 'Uses the face or fingerprint saved on your phone. A fingerprint is safer: a photo can fool some face unlocks.';
export const HIDDEN_BIOMETRIC_UNAVAILABLE_TEXT = Platform.OS === 'android'
  ? "Hidden chats need a fingerprint. Add one in your phone's settings."
  : BIOMETRIC_UNAVAILABLE_TEXT;
const bioService = (key: string) => `${BIO_SERVICE}.${key}`;
const BIO_OPTIONS = { accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_ANY, accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY } as const;

const bioKeys = (key: string): string[] => (key === HIDDEN_BIO_KEY ? [key] : keysFor(key));
/** Stores a random token behind the biometric prompt. Reading it back later is the unlock. */
export async function enableBiometric(key: string): Promise<boolean> {
  try {
    if (key !== HIDDEN_BIO_KEY && (await phoneBioReady())) {
      // Shown once now, so a lock is never left relying on a window that does not work on this phone.
      if ((await phoneBio()?.authenticate('Turn on face or fingerprint', 'Cancel')) !== true) return false;
      writeJson(K_PHONE_BIO, [...new Set([...phoneBioKeys(), ...bioKeys(key)])]);
      return true;
    }
    if (!(await biometricsAvailable())) return false;
    let ok = true;
    for (const k of bioKeys(key)) {
      const r = await Keychain.setGenericPassword('hc', bytesToHex(randomBytes(32)), { service: bioService(k), ...BIO_OPTIONS });
      ok = ok && !!r;
    }
    return ok;
  } catch {
    return false;
  }
}
export async function disableBiometric(key: string): Promise<void> {
  const services = bioKeys(key);
  const left = phoneBioKeys().filter(k => !services.includes(k));
  if (left.length !== phoneBioKeys().length) writeJson(K_PHONE_BIO, left);
  // The token older builds saved by bare id goes too, unless the other system's lock still uses it.
  if (key !== HIDDEN_BIO_KEY && !lockedKeys(rawChatId(key)).some(k => !services.includes(k))) services.push(rawChatId(key));
  for (const k of services) {
    try {
      await Keychain.resetGenericPassword({ service: bioService(k) });
    } catch {
      /* nothing stored */
    }
  }
}
/** Shows the system prompt. Cancelled or failed means { ok: false }: the caller falls back to the keypad without a message. */
export async function authenticateBiometric(key: string, reason: string): Promise<{ ok: boolean }> {
  try {
    if (key !== HIDDEN_BIO_KEY && phoneBioKeys().includes(activeKey(key))) {
      return { ok: (await phoneBio()?.authenticate(reason, 'Use passcode')) === true };
    }
    // A missing item returns false without a prompt, so the older bare-id token is tried next.
    const services = key === HIDDEN_BIO_KEY ? [key] : [activeKey(key), rawChatId(key)];
    for (const k of services) {
      const got = await Keychain.getGenericPassword({
        service: bioService(k),
        accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_ANY,
        authenticationPrompt: { title: reason },
      });
      if (got) return { ok: !!got.password };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}
export const shakeAvailable = (): boolean => true;
/** How hard to shake can be chosen on Android only: iPhones decide that themselves. */
export const shakeForceAvailable = Platform.OS === 'android';
// Android banner code and the iOS notification service extension show generic text for these chats.
export const NOTIFICATION_REWRITE_READY = true;
export const NOTIFICATION_PENDING_TEXT = 'Hiding names in notifications needs an app update that is not in this build yet.';

/* ───────── Reset with the account password ───────── */

/**
 * Re-authenticates with the real login endpoint. The response is only inspected: no session
 * is stored. A device-approval response is not treated as success. The login must be `userId`'s own:
 * any other account's password would let someone holding the phone clear these locks.
 */
export async function verifyAccountPassword(identifier: string, password: string, userId: string): Promise<{ ok: boolean; message?: string; otherAccount?: boolean }> {
  const id = identifier.trim();
  if (!id || !password) return { ok: false, message: 'Enter your email or phone and your password.' };
  const body: Record<string, string> = { password };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id)) body.email = id;
  else body.phoneNumber = id.replace(/\D+/g, '');
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    const data = json?.responseObject ?? json;
    if (!res.ok) return { ok: false, message: data?.message || "That password didn't match." };
    if (data?.requiresApproval) return { ok: false, message: 'This account needs device approval. Try again after approving.' };
    const signedIn = data?.user?.user_id ?? data?.user_id;
    if (!data?.token || signedIn == null || String(signedIn) !== userId) return { ok: false, otherAccount: !!data?.token };
    return { ok: true };
  } catch {
    return { ok: false, message: "Couldn't reach HopeChat. Check your connection and try again." };
  }
}

/* ───────── Sync between the user's devices ───────── */

const BASE = '/api/v2/hopechat/chat-locks';
const K_OWNER = 'locks_owner';
const K_REMOVED = 'locks_removed_v1';
/** Account whose locks are loaded. Empty until signed in: then nothing is sent. */
let owner = '';
let secretsReady: Promise<void> = Promise.resolve();
const removedAt = new Map<string, number>();
const removedIds = () => [...new Set(readJson<string[]>(K_REMOVED, []).flatMap(keysFor))];
function forgetRemoval(id: string) {
  const ids = removedIds();
  if (ids.includes(id)) writeJson(K_REMOVED, ids.filter(i => i !== id));
}

type ServerLock = { chatId: string; len: number; since: number; autoLock: AutoLock; showInList: boolean; version: number; passcodeSet: boolean };

/** Uploads a passcode. With `ifVersion` it only replaces the passcode this device already knew. */
async function pushPasscode(id: string, code: string, ifVersion?: number): Promise<void> {
  const rec = locks()[id];
  if (!owner || !rec) return;
  const forOwner = owner;
  const res = await v2Request('PUT', `${BASE}/${enc(id)}`, {
    passcode: code, since: rec.since, autoLock: rec.autoLock, showInList: rec.showInList, ...(ifVersion === undefined ? {} : { ifVersion }),
  });
  const lock: ServerLock | undefined = res.data?.lock;
  if (!res.ok || !lock || owner !== forOwner || !locks()[id]) return;
  if (res.data.applied) patchRecord(id, { synced: true, passcodeSet: true, pending: false, version: lock.version, touched: Date.now() });
  else adoptServerPasscode(id, lock); // another device got there first: its passcode wins
  if (locks()[id]?.settingsDirty) await pushSettings(id);
}
/** The passcode changed elsewhere: the local hash is out of date, so the next entry asks the server. */
function adoptServerPasscode(id: string, s: ServerLock): void {
  secretCache.delete(chatKey(id));
  sessions.delete(id);
  putAttempts(id, NO_ATTEMPTS);
  patchRecord(id, { hash: '', salt: '', len: s.len, version: s.version, synced: true, passcodeSet: true, pending: false });
  void persistSecrets();
}
async function pushSettings(chatId: string): Promise<void> {
  const rec = locks()[String(chatId)];
  if (!owner || !rec?.synced) return;
  const sent = { autoLock: rec.autoLock, showInList: rec.showInList };
  const res = await v2Request('PATCH', `${BASE}/${enc(String(chatId))}`, sent);
  const now = locks()[String(chatId)];
  if (res.ok && now && now.autoLock === sent.autoLock && now.showInList === sent.showInList) patchRecord(chatId, { settingsDirty: false });
}
async function pushRemoval(chatId: string): Promise<void> {
  const res = await v2Request('DELETE', `${BASE}/${enc(chatId)}`);
  if (res.ok) forgetRemoval(chatId);
}

/** Switches to the signed-in account's locks. The previous account's are set aside, not mixed in. */
export async function setLockOwner(userId: string): Promise<void> {
  store();
  await secretsReady;
  if (!userId || owner === userId) return;
  const prev = readJson<string>(K_OWNER, '');
  if (prev && prev !== userId) {
    writeJson(`${K_LOCKS}@${prev}`, locks());
    writeJson(`${K_REMOVED}@${prev}`, removedIds());
    writeJson(K_LOCKS, readJson<LockMap>(`${K_LOCKS}@${userId}`, {}));
    writeJson(K_REMOVED, readJson<string[]>(`${K_REMOVED}@${userId}`, []));
    sessions.clear();
    attemptsMem.clear();
  }
  owner = userId;
  if (!prev) {
    // First sign-in with sync: the locks already on this phone belong to this account.
    for (const id of lockedChatIds()) {
      const sec = secretCache.get(`chat:${id}`);
      if (sec) {
        secretCache.set(chatKey(id), sec);
        secretCache.delete(`chat:${id}`);
      }
    }
    await persistSecrets();
  }
  writeJson(K_OWNER, userId);
}

let syncing: Promise<void> | null = null;
let again = false;
/** Pulls the account's locks and sends what is waiting. Safe to call often; changes nothing on an old server. */
export function syncChatLocks(): Promise<void> {
  if (syncing) {
    again = true;
    return syncing;
  }
  syncing = (async () => {
    do {
      again = false;
      await runSync();
    } while (again);
  })().catch(() => {}).finally(() => { syncing = null; });
  return syncing;
}
async function runSync(): Promise<void> {
  const forOwner = owner;
  if (!forOwner) return;
  await Promise.all(removedIds().map(pushRemoval));
  const startedAt = Date.now();
  const res = await v2Request('GET', `${BASE}?scoped=1`);
  if (!res.ok || !Array.isArray(res.data?.locks) || owner !== forOwner) return;
  const server = new Map<string, ServerLock>((res.data.locks as ServerLock[]).map(l => [String(l.chatId), l]));
  const gone = new Set(removedIds());
  // Changed here after the request left: the reply is older than what we have.
  const stale = (id: string) => (removedAt.get(id) ?? 0) > startedAt || (locks()[id]?.touched ?? 0) > startedAt;

  for (const [id, s] of server) {
    if (gone.has(id) || stale(id)) continue;
    const rec = locks()[id];
    const shared = { autoLock: s.autoLock, showInList: s.showInList };
    if (!rec) {
      writeJson(K_LOCKS, {
        ...locks(),
        [id]: { hash: '', salt: '', len: s.len, since: s.since, ...shared, version: s.version, passcodeSet: s.passcodeSet, synced: true },
      });
      continue;
    }
    patchRecord(id, { synced: true, passcodeSet: s.passcodeSet, ...(rec.settingsDirty ? {} : shared) });
    if (s.passcodeSet && s.version !== (rec.version ?? 0)) adoptServerPasscode(id, s);
    if (rec.settingsDirty) await pushSettings(id);
  }

  for (const id of lockedChatIds()) {
    const rec = locks()[id];
    if (!rec || server.has(id) || stale(id)) continue;
    if (rec.synced) {
      dropLocal(id); // removed on another device
      continue;
    }
    // Locked before sync (or while offline): upload the lock now, the passcode on its next correct entry.
    const put = await v2Request('PUT', `${BASE}/${enc(id)}`, { len: rec.len, since: rec.since, autoLock: rec.autoLock, showInList: rec.showInList });
    if (put.ok && owner === forOwner && locks()[id]) patchRecord(id, { synced: true });
  }
}

/* ───────── Telling the server which pushes to redact ───────── */

const K_REPORTED = 'redaction_reported_v1';
const K_DEVICE = 'device_id';
function privacyDeviceId(): string {
  let id = store().getString(K_DEVICE);
  if (!id) {
    id = bytesToHex(randomBytes(16));
    store().set(K_DEVICE, id);
  }
  return id;
}
let publishing: Promise<void> = Promise.resolve();
/** Sends what changed to the server so its push already says only "New message". Failures retry next time. */
export function publishRedaction(): Promise<void> {
  publishing = publishing.then(runPublish).catch(() => {});
  return publishing;
}
async function runPublish(): Promise<void> {
  const forOwner = owner;
  if (!forOwner) return;
  const locked = new Set(lockedChatIds().map(rawChatId));
  const hidden = new Set(hiddenChatIds().map(rawChatId));
  const mapKey = `${K_REPORTED}@${forOwner}`;
  const sent = readJson<Record<string, string>>(mapKey, {});
  for (const id of new Set([...locked, ...hidden, ...Object.keys(sent)])) {
    const flags = `${locked.has(id) ? 1 : 0}${hidden.has(id) ? 1 : 0}`;
    if (sent[id] === flags || !/^\d+$/.test(id)) continue;
    const res = await v2Request('PUT', `/api/v2/chats/${id}/device-privacy`, {
      deviceId: privacyDeviceId(), locked: locked.has(id), hidden: hidden.has(id),
    });
    if (owner !== forOwner) return;
    if (!res.ok) continue;
    if (flags === '00') delete sent[id];
    else sent[id] = flags;
    store().set(mapKey, JSON.stringify(sent));
  }
}
/** Calls back whenever locks or hidden chats may have changed, without re-rendering anything. */
export const onPrivacyChange = (listener: () => void): (() => void) => subscribe(listener);

/* ───────── Vault sync (not built) ───────── */

// MOCK(backend): optional multi-device sync of the hidden list through the E2EE vault,
// backend guide 13. No endpoint exists; nothing is sent.
export async function syncPrivacyToVault(): Promise<{ synced: false; reason: 'not_available' }> {
  void V2_MOCKS_ENABLED;
  return { synced: false, reason: 'not_available' };
}

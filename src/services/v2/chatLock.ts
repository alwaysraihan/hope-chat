import { useSyncExternalStore } from 'react';
import { createMMKV } from 'react-native-mmkv';
import * as Keychain from 'react-native-keychain';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { API_BASE_URL } from '../../config/env';
import { V2_MOCKS_ENABLED } from './mockFlag';

/**
 * HopeChat 2.0 chat lock and hidden chats. A SCREEN LOCK ON THIS DEVICE, not extra
 * encryption (backend guide section 13). Per-chat locks, the hidden list and the secret
 * code live in MMKV instance 'hc-privacy'. Passcodes are never stored: only a salted
 * PBKDF2-SHA256 hash, kept in the device keychain (service 'hc-chatlock-hash'); an older hash in MMKV is
 * moved there on first load. Face ID / fingerprint unlock reads back a random token stored in the keychain
 * with biometric access control. Nothing here sends data to a server except the password re-check
 * used to reset a lock (POST /api/v1/auth/login, which exists today).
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
export function verifySecret(code: string, s: Secret): boolean {
  const h = hashSecret(code, s.salt).hash;
  if (h.length !== s.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < h.length; i++) diff |= h.charCodeAt(i) ^ s.hash.charCodeAt(i);
  return diff === 0;
}

/* ───────── Storage ───────── */

export type KV = { getString(k: string): string | undefined; set(k: string, v: string): void; remove(k: string): unknown };
let kv: KV | null = null;
function store(): KV {
  if (!kv) {
    kv = createMMKV({ id: 'hc-privacy' }) as unknown as KV;
    void loadSecrets();
  }
  return kv;
}
/** Tests only. */
export function __setStoreForTests(s: KV | null): void {
  kv = s;
  secretCache.clear();
  sessions.clear();
  attemptsMem.clear();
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

export type ChatLockRecord = Secret & { len: number; since: number; autoLock: AutoLock; showInList: boolean; biometric?: boolean };
type LockMap = Record<string, ChatLockRecord>;
const K_LOCKS = 'locks_v1';

const locks = (): LockMap => readJson<LockMap>(K_LOCKS, {});
export function getChatLock(chatId: string): ChatLockRecord | null {
  const rec = locks()[String(chatId)];
  if (!rec) return null;
  const sec = secretCache.get(chatKey(chatId));
  return sec ? { ...rec, ...sec } : rec; // hash and salt come from the keychain cache once loaded
}
export function isChatLocked(chatId: string | number | null | undefined): boolean {
  return chatId != null && !!locks()[String(chatId)];
}
export function lockedChatIds(): string[] {
  return Object.keys(locks());
}
/** Locked chats can opt out of the main list (they then only show in the Locked chats folder). */
export function isChatInMainList(chatId: string): boolean {
  const l = locks()[String(chatId)];
  return !l || l.showInList;
}
export function setChatLock(chatId: string, code: string, prev?: Partial<ChatLockRecord>): void {
  const secret = hashSecret(code);
  secretCache.set(chatKey(chatId), secret);
  const rec: ChatLockRecord = {
    ...secret,
    biometric: prev?.biometric ?? false,
    len: code.length,
    since: prev?.since ?? Date.now(),
    autoLock: prev?.autoLock ?? 60,
    showInList: prev?.showInList ?? true,
  };
  writeJson(K_LOCKS, { ...locks(), [String(chatId)]: rec });
  sessions.set(String(chatId), Date.now()); // the person who just set it is already inside
  void persistSecrets();
}
export function updateChatLock(chatId: string, patch: Partial<Pick<ChatLockRecord, 'autoLock' | 'showInList' | 'biometric'>>): void {
  const cur = getChatLock(chatId);
  const raw = locks()[String(chatId)];
  if (cur && raw) writeJson(K_LOCKS, { ...locks(), [String(chatId)]: { ...raw, ...patch } });
}
/** Removing a lock never touches messages. */
export function removeChatLock(chatId: string): void {
  const all = { ...locks() };
  delete all[String(chatId)];
  sessions.delete(String(chatId));
  store().remove(attemptKey(chatId));
  attemptsMem.delete(String(chatId));
  secretCache.delete(chatKey(chatId));
  void disableBiometric(chatId);
  writeJson(K_LOCKS, all);
  void persistSecrets();
}
export function removeAllChatLocks(): void {
  lockedChatIds().forEach(id => store().remove(attemptKey(id)));
  sessions.clear();
  attemptsMem.clear();
  lockedChatIds().forEach(id => { secretCache.delete(chatKey(id)); void disableBiometric(id); });
  writeJson(K_LOCKS, {});
  void persistSecrets();
}

/* Unlock sessions live in memory only: a restart locks everything again. */
const sessions = new Map<string, number>();
export function isChatUnlocked(chatId: string, now = Date.now()): boolean {
  const l = getChatLock(chatId);
  if (!l) return true;
  const at = sessions.get(String(chatId));
  if (at == null) return false;
  return l.autoLock === -1 ? true : now - at < l.autoLock * 1000;
}
export function lockAllSessions(): void {
  sessions.clear();
  emit();
}

const attemptKey = (id: string | number) => `attempts_${id}`;
const attemptsMem = new Map<string, Attempts>();
export function getAttempts(key: string): Attempts {
  return attemptsMem.get(key) ?? readJson<Attempts>(attemptKey(key), NO_ATTEMPTS);
}
function putAttempts(key: string, a: Attempts) {
  attemptsMem.set(key, a);
  store().set(attemptKey(key), JSON.stringify(a));
}

export type UnlockResult =
  | { ok: true }
  | { ok: false; paused: boolean; remainingMs: number; triesLeft: number };

/** Checks a passcode, keeps the wrong-try counter (survives restarts) and the pause. */
export function attemptUnlock(chatId: string, code: string, now = Date.now()): UnlockResult {
  const lock = getChatLock(chatId);
  const a = getAttempts(chatId);
  const remaining = cooldownRemainingMs(a, now);
  if (remaining > 0) return { ok: false, paused: true, remainingMs: remaining, triesLeft: 0 };
  if (lock && !lock.hash) return { ok: false, paused: false, remainingMs: 0, triesLeft: triesLeft(a) }; // keychain not read yet: not a wrong try
  if (lock && verifySecret(code, lock)) {
    putAttempts(chatId, NO_ATTEMPTS);
    sessions.set(String(chatId), now);
    emit();
    return { ok: true };
  }
  const next = registerFailure(a, now);
  putAttempts(chatId, next);
  const left = cooldownRemainingMs(next, now);
  return { ok: false, paused: left > 0, remainingMs: left, triesLeft: left > 0 ? 0 : triesLeft(next) };
}
/** Opens the chat after a successful Face ID / fingerprint check. Clears the wrong-try counter. */
export function unlockWithBiometric(chatId: string, now = Date.now()): void {
  putAttempts(chatId, NO_ATTEMPTS);
  sessions.set(String(chatId), now);
  emit();
}
/** For the Change passcode step: same check, no session side effect beyond what unlock does. */
export const checkPasscode = attemptUnlock;

/* ───────── Hidden chats and secret code ───────── */

const K_HIDDEN = 'hidden_v1';
const K_SECRET = 'secret_v1';
const K_SECRET_SET = 'secret_set_v1'; // marker kept in MMKV once the hash itself lives in the keychain
const K_HSET = 'hidden_settings_v1';

export function hiddenChatIds(): string[] {
  return readJson<string[]>(K_HIDDEN, []);
}
export function isChatHidden(chatId: string | number | null | undefined): boolean {
  return chatId != null && hiddenChatIds().includes(String(chatId));
}
export function hideChat(chatId: string): void {
  const ids = hiddenChatIds();
  if (!ids.includes(String(chatId))) writeJson(K_HIDDEN, [...ids, String(chatId)]);
}
export function unhideChat(chatId: string): void {
  writeJson(K_HIDDEN, hiddenChatIds().filter(i => i !== String(chatId)));
}
const readSecretCode = (): Secret | null => secretCache.get(CODE_KEY) ?? readJson<Secret | null>(K_SECRET, null);
export function hasSecretCode(): boolean {
  return !!readSecretCode() || readJson<boolean>(K_SECRET_SET, false);
}
export function setSecretCode(code: string): void {
  const secret = hashSecret(code);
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
const chatKey = (id: string | number) => `chat:${id}`;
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
export const BIOMETRIC_UNAVAILABLE_TEXT = "Face ID or fingerprint isn't set up on this device";
const bioService = (key: string) => `${BIO_SERVICE}.${key}`;
const BIO_OPTIONS = { accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_ANY, accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY } as const;

/** Stores a random token behind the biometric prompt. Reading it back later is the unlock. */
export async function enableBiometric(key: string): Promise<boolean> {
  try {
    if (!(await biometricsAvailable())) return false;
    const r = await Keychain.setGenericPassword('hc', bytesToHex(randomBytes(32)), { service: bioService(key), ...BIO_OPTIONS });
    return !!r;
  } catch {
    return false;
  }
}
export async function disableBiometric(key: string): Promise<void> {
  try {
    await Keychain.resetGenericPassword({ service: bioService(key) });
  } catch {
    /* nothing stored */
  }
}
/** Shows the system prompt. Cancelled or failed means { ok: false }: the caller falls back to the keypad without a message. */
export async function authenticateBiometric(key: string, reason: string): Promise<{ ok: boolean }> {
  try {
    const got = await Keychain.getGenericPassword({
      service: bioService(key),
      accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_ANY,
      authenticationPrompt: { title: reason },
    });
    return { ok: !!got && !!got.password };
  } catch {
    return { ok: false };
  }
}
export const shakeAvailable = (): boolean => true;
// Needs an iOS notification service extension / Android data-only handler (backend guide 13, option 1).
export const NOTIFICATION_REWRITE_READY = false;
export const NOTIFICATION_PENDING_TEXT = 'Hiding names in notifications needs an app update that is not in this build yet.';

/* ───────── Reset with the account password ───────── */

/**
 * Re-authenticates with the real login endpoint. The response is only inspected: no session
 * is stored. A device-approval response is not treated as success.
 */
export async function verifyAccountPassword(identifier: string, password: string): Promise<{ ok: boolean; message?: string }> {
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
    return { ok: true };
  } catch {
    return { ok: false, message: "Couldn't reach HopeChat. Check your connection and try again." };
  }
}

/* ───────── Vault sync (not built) ───────── */

// MOCK(backend): optional multi-device sync of the locked/hidden list through the E2EE vault,
// backend guide 13 ("Multi-device sync is optional"). No endpoint exists; nothing is sent.
export async function syncPrivacyToVault(): Promise<{ synced: false; reason: 'not_available' }> {
  void V2_MOCKS_ENABLED;
  return { synced: false, reason: 'not_available' };
}

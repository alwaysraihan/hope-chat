/**
 * Persistent ratchet sessions and decrypted-message cache.
 *
 * TWO STORES, AND WHY BOTH ARE REQUIRED
 * -------------------------------------
 * 1. SESSIONS — the Double Ratchet state per conversation. A ratchet is
 *    stateful: chain keys advance with every message. Lose the state and every
 *    future message from that peer is undecryptable, forever. It therefore has
 *    to survive app restarts, and it has to be written back after EVERY
 *    encrypt/decrypt, not at some convenient later point.
 *
 * 2. PLAINTEXT — decrypted message bodies, keyed by message id.
 *
 *    This is what makes the app feel like Telegram. Ratchet keys are
 *    directional and ordered: message N's key only exists after advancing the
 *    chain N times, so re-deriving during render would be O(n) per message and
 *    would get slower as a conversation grows. Decrypt ONCE on receipt, keep
 *    the plaintext, and let the UI read plaintext only. Rendering then never
 *    touches cryptography at all.
 *
 * STORAGE CAVEAT
 * MMKV is not hardware-backed, so the cached plaintext is only as private as
 * the device. That is the same trade WhatsApp makes with its local database —
 * the protection is against the SERVER and the network, which is what E2EE is
 * for. An attacker holding an unlocked device has already won.
 */
import { type MMKV } from 'react-native-mmkv';
import { openSecureStore } from './secureStore';

import type { RatchetState } from './doubleRatchet';

let _sessions: MMKV | null = null;
let _plain: MMKV | null = null;

function sessions(): MMKV {
  if (!_sessions) _sessions = openSecureStore('hopechat-e2ee-sessions-v1');
  return _sessions;
}

function plaintext(): MMKV {
  if (!_plain) _plain = openSecureStore('hopechat-e2ee-plaintext-v1');
  return _plain;
}

// ── Ratchet sessions ────────────────────────────────────────────────────────

const sessionKey = (conversationId: string, peerDeviceId: string) =>
  `s:${conversationId}:${peerDeviceId}`;

export function loadSession(
  conversationId: string,
  peerDeviceId: string,
): RatchetState | null {
  try {
    const raw = sessions().getString(sessionKey(conversationId, peerDeviceId));
    return raw ? (JSON.parse(raw) as RatchetState) : null;
  } catch {
    return null;
  }
}

export function saveSession(
  conversationId: string,
  peerDeviceId: string,
  state: RatchetState,
): void {
  try {
    sessions().set(sessionKey(conversationId, peerDeviceId), JSON.stringify(state));
  } catch {
    // A failed write means the next message cannot be decrypted. Loud, because
    // silently continuing produces a session that diverges from the peer's.
    console.warn('[e2ee] FAILED to persist ratchet session — session may desync');
  }
}

export function hasSession(conversationId: string, peerDeviceId: string): boolean {
  return loadSession(conversationId, peerDeviceId) != null;
}

const OLD = '#old';
const builtOnKey = (conversationId: string, peerDeviceId: string) => `k:${conversationId}:${peerDeviceId}`;

/**
 * The session to SEND on. When the other phone has a new signed prekey, it signed out and in again and lost its side:
 * null, so the caller starts a new session. The old one is kept for messages from it that are still on their way.
 */
export function sessionForSending(conversationId: string, peer: { deviceId: string; signedPreKeyId: number }): RatchetState | null {
  const state = loadSession(conversationId, peer.deviceId);
  try {
    const key = builtOnKey(conversationId, peer.deviceId);
    const builtOn = state ? sessions().getString(key) : undefined;
    const now = String(peer.signedPreKeyId);
    if (builtOn !== now) sessions().set(key, now);
    // No record: we cannot tell whether they still have their side. Starting again is always safe.
    if (!state || builtOn === now) return state;
    saveSession(conversationId, peer.deviceId + OLD, state);
    sessions().remove(sessionKey(conversationId, peer.deviceId));
    writePendingHeader(conversationId, peer.deviceId, null);
    return null;
  } catch {
    return state;
  }
}
/** The other phone started this session, and said which signed prekey it had then. */
export function noteBuiltOn(conversationId: string, peerDeviceId: string, signedPreKeyId: number | undefined): void {
  try {
    sessions().set(builtOnKey(conversationId, peerDeviceId), String(signedPreKeyId ?? ''));
  } catch {
    /* best-effort */
  }
}
export const loadOldSession = (conversationId: string, peerDeviceId: string) => loadSession(conversationId, peerDeviceId + OLD);
export const saveOldSession = (conversationId: string, peerDeviceId: string, state: RatchetState) =>
  saveSession(conversationId, peerDeviceId + OLD, state);

/**
 * The X3DH ephemeral key that started the session we RECEIVED on, so a replay
 * of that same first message can never replace a session that has moved on,
 * while a genuinely new header (the peer reinstalled) can.
 */
const originKey = (conversationId: string, peerDeviceId: string) =>
  `o:${conversationId}:${peerDeviceId}`;

export function readSessionOrigin(conversationId: string, peerDeviceId: string): string | null {
  try {
    return sessions().getString(originKey(conversationId, peerDeviceId)) || null;
  } catch {
    return null;
  }
}

export function writeSessionOrigin(
  conversationId: string,
  peerDeviceId: string,
  ephemeralKey: string,
): void {
  try {
    sessions().set(originKey(conversationId, peerDeviceId), ephemeralKey);
  } catch {
    /* best-effort: without it a new header is still accepted */
  }
}

/**
 * The X3DH header of a session WE started, kept until the peer answers on it.
 * Every envelope carries it until then, so losing the first message does not
 * leave the peer unable to read the rest (as Signal does).
 */
const pendingHeaderKey = (conversationId: string, peerDeviceId: string) =>
  `px:${conversationId}:${peerDeviceId}`;

export function readPendingHeader<T>(conversationId: string, peerDeviceId: string): T | null {
  try {
    const raw = sessions().getString(pendingHeaderKey(conversationId, peerDeviceId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writePendingHeader(
  conversationId: string,
  peerDeviceId: string,
  header: unknown | null,
): void {
  try {
    sessions().set(pendingHeaderKey(conversationId, peerDeviceId), header ? JSON.stringify(header) : '');
  } catch {
    /* best-effort */
  }
}

// ── Decrypted plaintext cache ───────────────────────────────────────────────

const plainKey = (id: string) => `p:${id}`;

/**
 * Older and newer chats number their messages separately, so message 25200 can exist twice for one person. `w:<id>` says
 * which chat a saved text belongs to; the second message with the same number is saved as "<chat>/<id>". Texts saved by
 * earlier app versions have no `w:` until someone proves whose they are (`isUnproven`).
 */
const ownerKey = (id: string) => `w:${id}`;
const apart = (id: string, chat: string) => `${chat}/${id}`;
const rawText = (id: string): string | null => plaintext().getString(plainKey(id)) || null;

/** Under which id this chat's text is saved, or null when it is not. */
function slotOf(id: string, chat?: string): string | null {
  const text = rawText(id);
  if (!chat) return text == null ? null : id;
  const owner = plaintext().getString(ownerKey(id));
  if (text != null && owner === chat) return id;
  if (rawText(apart(id, chat)) != null) return apart(id, chat);
  return text != null && !owner ? id : null;
}

let savedListener: ((id: string) => void) | null = null;
/** The history backup hears about each end-to-end message this phone reads or sends. */
export function onPlaintextSaved(listener: (id: string) => void): void {
  savedListener = listener;
}
export function forgetPlaintextListener(): void {
  savedListener = null;
}

type SaveOpts = { chat?: string; backedUp?: boolean };
/**
 * Always say the `chat` when it is known. `backedUp: false` for old-format messages, which any phone of this person can
 * still open by itself.
 */
export function cachePlaintext(messageId: string, text: string, opts?: SaveOpts): void {
  if (!messageId) return;
  const chat = opts?.chat;
  try {
    let id = messageId;
    if (chat) {
      const there = rawText(messageId);
      const owner = plaintext().getString(ownerKey(messageId));
      if (there != null && owner !== chat && (owner || there !== text)) id = apart(messageId, chat);
      else if (owner !== chat) plaintext().set(ownerKey(messageId), chat);
    }
    plaintext().set(plainKey(id), text);
    if (opts?.backedUp !== false) savedListener?.(id);
  } catch {
    /* the message still renders this session; only the cache is lost */
  }
}

/** From the backup: saved, without being backed up again. True when it was not here yet. */
export function restorePlaintext(messageId: string, text: string, chat?: string): boolean {
  try {
    const slot = slotOf(messageId, chat);
    const proven = slot != null && !(chat && isUnproven(messageId, chat));
    if (proven) return false;
    const isNew = slot == null || rawText(slot) !== text;
    cachePlaintext(messageId, text, { chat, backedUp: false });
    return isNew;
  } catch {
    return false;
  }
}

export function allPlaintextIds(): string[] {
  try {
    // "@" and "~": backup notes that an older app version saved as if they were messages.
    return plaintext().getAllKeys().filter(k => k.startsWith('p:') && k[2] !== '@' && k[2] !== '~').map(k => k.slice(2));
  } catch {
    return [];
  }
}

export function readPlaintext(messageId: string, chat?: string): string | null {
  if (!messageId) return null;
  try {
    const slot = slotOf(messageId, chat);
    return slot == null ? null : rawText(slot);
  } catch {
    return null;
  }
}
/** A text saved by an earlier version: it may belong to another chat's message with the same number. */
export function isUnproven(messageId: string, chat: string): boolean {
  try {
    return slotOf(messageId, chat) === messageId && !plaintext().getString(ownerKey(messageId));
  } catch {
    return false;
  }
}
/** This chat's own key was already used on it, so the text saved for it is right. */
export function claimPlaintext(messageId: string, chat: string): void {
  try {
    plaintext().set(ownerKey(messageId), chat);
  } catch {
    /* asked again next time */
  }
}
export function plaintextOwner(id: string): string | null {
  try {
    return plaintext().getString(ownerKey(id)) || null;
  } catch {
    return null;
  }
}
/** For good: the text of messages that disappeared or were deleted for everyone. */
export function forgetPlaintext(ids: string[]): void {
  try {
    for (const id of ids) {
      plaintext().remove(plainKey(id));
      plaintext().remove(ownerKey(id));
    }
  } catch {
    /* tried again next time */
  }
}

/**
 * Wipe both stores. MUST run on logout: leaving decrypted message bodies and
 * live ratchet sessions on a shared device would undo the point of encrypting
 * them in the first place.
 */
export function clearAllE2eeData(): void {
  try {
    sessions().clearAll();
  } catch {
    /* best-effort */
  }
  try {
    plaintext().clearAll();
  } catch {
    /* best-effort */
  }
}

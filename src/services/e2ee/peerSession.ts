/**
 * Resolves the peer key bundle a conversation needs, and decides which
 * encryption scheme a message should use.
 *
 * This is the seam between the new protocol and the old one, and the rules it
 * enforces matter more than the code:
 *
 *  1. If the peer has published keys, use HC2 (real E2EE).
 *  2. If they have NOT — their app predates this — fall back to the legacy
 *     scheme so the conversation still works. Refusing would break messaging
 *     for everyone whose peer has not updated, which is most people on day one.
 *  3. Never silently DOWNGRADE a conversation that has already used HC2. Once a
 *     session exists, a sudden "peer has no keys" is what a downgrade attack
 *     looks like, and it must not be honoured.
 *
 * Bundles are cached because fetching one CONSUMES a one-time prekey server
 * side. Fetching per message would burn the peer's entire prekey pool in a
 * single conversation.
 */
import { type MMKV } from 'react-native-mmkv';
import { openSecureStore } from './secureStore';

import { fetchPeerBundles } from './keyDirectory';
import { hasSession } from './sessionStore';
import { notePeerKeys, trackPeerIdentity, type IdentityCheck } from './safetyNumber';
import { bundleSupportsMedia, bundleSupportsV2, type PeerBundle } from './x3dh';
import { deviceId } from './identity';
import { fetchMemberDevices } from './groupSenderKeys';
import {
  E2EE_V2_SENDING_ENABLED,
  encryptOutgoing,
  encryptOutgoingMultiDevice,
} from './secureMessaging';

let _store: MMKV | null = null;
function store(): MMKV {
  if (!_store) _store = openSecureStore('hopechat-e2ee-peerbundles-v1');
  return _store;
}

/** Remembers that a conversation has gone encrypted, so it cannot go back. */
const upgradedKey = (conversationId: string) => `upgraded:${conversationId}`;

export function markConversationEncrypted(conversationId: string): void {
  try {
    store().set(upgradedKey(conversationId), '1');
  } catch {
    /* best-effort */
  }
}

export function conversationIsEncrypted(conversationId: string): boolean {
  try {
    return store().getString(upgradedKey(conversationId)) === '1';
  } catch {
    return false;
  }
}

const bundleKey = (peerUserId: string) => `bundle:${peerUserId}`;
const allBundlesKey = (peerUserId: string) => `bundles:${peerUserId}`;

/**
 * Every device the peer has published.
 *
 * A message must be encrypted once PER DEVICE — a ratchet session is between
 * two devices, so a session with the phone produces ciphertext the tablet
 * cannot open. Returning them all lets the caller fan out.
 */
export function cachedPeerBundles(peerUserId: string): PeerBundle[] {
  try {
    const raw = store().getString(allBundlesKey(peerUserId));
    const parsed = raw ? (JSON.parse(raw) as PeerBundle[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readCachedBundle(peerUserId: string): PeerBundle | null {
  try {
    const raw = store().getString(bundleKey(peerUserId));
    return raw ? (JSON.parse(raw) as PeerBundle) : null;
  } catch {
    return null;
  }
}

export type PeerKeyResult =
  | { mode: 'e2ee'; bundle: PeerBundle; identity: IdentityCheck }
  | { mode: 'legacy'; reason: 'no-keys' | 'peer-not-v2' }
  | { mode: 'blocked'; reason: 'downgrade-refused' };

/**
 * Get the bundle for a peer, fetching one only when a session does not already
 * exist. `peerDeviceId` from a cached bundle is what keys the ratchet session.
 */
export async function resolvePeerKeys(
  token: string,
  conversationId: string,
  peerUserId: string,
): Promise<PeerKeyResult> {
  await refreshPeerDevices(token, peerUserId);
  const cached = readCachedBundle(peerUserId);
  if (cached && hasSession(conversationId, cached.deviceId)) {
    // Session already running: no fetch, no prekey consumed.
    return { mode: 'e2ee', bundle: cached, identity: { status: 'unchanged' } };
  }

  const published = await fetchPeerBundles(token, peerUserId);
  // An encrypted chat stays encrypted when this person also signs in on an old app: seal for the phones that can read it.
  // The old one shows that it needs an update. Refusing to send because of it would stop the whole chat.
  // A session we already have with one of their phones counts too: they wrote to us encrypted, so we answer encrypted.
  const capable = published.filter(bundleSupportsV2);
  if (capable.some(b => hasSession(conversationId, b.deviceId))) markConversationEncrypted(conversationId);
  const readable = conversationIsEncrypted(conversationId) ? capable : [];
  const bundles = readable.length > 0 ? readable : published;
  if (bundles.length === 0) {
    if (conversationIsEncrypted(conversationId)) {
      // This conversation HAS been encrypted before. A peer suddenly having no
      // keys is indistinguishable from an attacker stripping them, so refuse
      // rather than quietly reverting to the weaker scheme.
      return { mode: 'blocked', reason: 'downgrade-refused' };
    }
    return { mode: 'legacy', reason: 'no-keys' };
  }

  // Capability gate: HC2 only if EVERY device can read it. A device that has
  // published keys but not `protocol >= 2` is an older build; sealing for the
  // others would leave it with a message it can never open.
  if (!bundles.every(bundleSupportsV2)) {
    if (conversationIsEncrypted(conversationId)) {
      return { mode: 'blocked', reason: 'downgrade-refused' };
    }
    return { mode: 'legacy', reason: 'peer-not-v2' };
  }

  // Keep EVERY device, not just the newest. A peer signed in on a phone and a
  // tablet must be able to read on both; encrypting only to the most recent one
  // leaves the other showing permanently undecryptable messages.
  try {
    store().set(allBundlesKey(peerUserId), JSON.stringify(bundles));
  } catch {
    /* best-effort */
  }
  const bundle = bundles[0]!;
  const identity = trackPeerIdentity(peerUserId, bundle.identityKey);

  try {
    store().set(bundleKey(peerUserId), JSON.stringify(bundle));
  } catch {
    /* best-effort */
  }
  // Only record the upgrade once we can actually PRODUCE HC2. Marking it while
  // sending is gated off would arm the downgrade refusal for a conversation
  // that never became encrypted, blocking sends for no reason.
  if (E2EE_V2_SENDING_ENABLED) markConversationEncrypted(conversationId);
  return { mode: 'e2ee', bundle, identity };
}

/** The device id a conversation's ratchet session is stored under. */
export function cachedPeerDeviceId(peerUserId: string): string | null {
  return readCachedBundle(peerUserId)?.deviceId ?? null;
}

export function clearPeerBundles(): void {
  deviceLists.clear();
  try {
    store().clearAll();
  } catch {
    /* best-effort */
  }
}

export type SealResult =
  | { kind: 'sealed'; wire: string }
  /** Use the legacy scheme (conversation never went encrypted). */
  | { kind: 'legacy' }
  /** Do not send: an already-encrypted conversation must not be downgraded. */
  | { kind: 'refuse' };

/**
 * One call for every 1:1 send path (text, media): resolves keys, seals for all
 * recipient devices, and applies the no-downgrade rule when sealing fails.
 */
export async function sealDirectMessage(
  token: string,
  conversationId: string,
  peerUserId: string,
  plaintext: string,
  myUserId?: string,
): Promise<SealResult> {
  const keys = await resolvePeerKeys(token, conversationId, peerUserId);
  if (keys.mode === 'blocked') return { kind: 'refuse' };
  if (keys.mode === 'legacy') return { kind: 'legacy' };
  const all = cachedPeerBundles(peerUserId);
  // A copy for this person's own other phones, so the message shows there too. It never stops the send.
  const mine = myUserId ? (await refreshPeerDevices(token, myUserId, false)) ?? [] : [];
  const others = mine.filter(b => b.deviceId !== deviceId() && bundleSupportsV2(b));
  const wire =
    all.length > 1 || others.length > 0
      ? encryptOutgoingMultiDevice(conversationId, all.length > 0 ? all : [keys.bundle], plaintext, others)
      : encryptOutgoing(conversationId, keys.bundle, plaintext);
  if (wire) return { kind: 'sealed', wire };
  return conversationIsEncrypted(conversationId) ? { kind: 'refuse' } : { kind: 'legacy' };
}

/** Short, because a message sent to a phone that was just replaced or signed in again cannot be opened there. */
const PROTOCOL_CHECK_MS = 10_000;
const deviceLists = new Map<string, { at: number; devices: PeerBundle[] }>();
const sameDevices = (a: PeerBundle[], b: PeerBundle[]) => {
  const names = (l: PeerBundle[]) => l.map(d => `${d.deviceId}:${d.identityKey}:${d.signedPreKeyId}`).sort().join();
  return names(a) === names(b);
};

/**
 * The phones this person uses now, checked at most every ten seconds. When they differ from the ones we encrypt for
 * (new phone, reinstall, signed in again), forget the old bundles: messages would otherwise keep going to a phone that is gone.
 */
async function refreshPeerDevices(token: string, peerUserId: string, watch = true): Promise<PeerBundle[] | null> {
  const known = deviceLists.get(peerUserId);
  if (known && Date.now() - known.at < PROTOCOL_CHECK_MS) return known.devices;
  const devices = (await fetchMemberDevices(token, [peerUserId]))?.[peerUserId];
  if (!devices) return known?.devices ?? null;
  deviceLists.set(peerUserId, { at: Date.now(), devices });
  if (devices.length === 0 || !watch) return devices;
  notePeerKeys(peerUserId, devices.map(d => d.identityKey));
  const cached = cachedPeerBundles(peerUserId);
  // Compared among phones that can read encrypted messages: only those are ever kept.
  if (cached.length > 0 && !sameDevices(cached, devices.filter(bundleSupportsV2))) {
    store().remove(bundleKey(peerUserId));
    store().remove(allBundlesKey(peerUserId));
  }
  return devices;
}

/**
 * Can every phone of this person open encrypted files? Asks the server's device list, which (unlike fetching key
 * bundles) uses up no one-time keys: the bundles kept with a running session still say what the phone could do when the
 * session began, so they would hide an update forever.
 */
export async function peerSupportsMedia(token: string, conversationId: string, peerUserId: string): Promise<boolean> {
  if (!token || !peerUserId) return false;
  if ((await resolvePeerKeys(token, conversationId, peerUserId)).mode !== 'e2ee') return false;
  const devices = ((await refreshPeerDevices(token, peerUserId)) ?? cachedPeerBundles(peerUserId)).filter(bundleSupportsV2);
  return devices.length > 0 && devices.every(bundleSupportsMedia);
}

/**
 * What is end-to-end encrypted when we write to this person now, by the same rules as resolvePeerKeys, without using up
 * any of their one-time keys. `mixed`: one of their phones can, another still has an older app. `null`: could not find out (no connection), so nothing should be claimed.
 */
export async function peerEncryption(
  token: string, conversationId: string, peerUserId: string,
): Promise<'all' | 'messages' | 'mixed' | 'none' | null> {
  const devices = token && peerUserId ? await refreshPeerDevices(token, peerUserId) : null;
  if (!devices) return null;
  const capable = devices.filter(bundleSupportsV2);
  const encrypted = conversationIsEncrypted(conversationId);
  if (capable.length === 0) return encrypted ? null : 'none';
  if (!encrypted && capable.length < devices.length && !capable.some(b => hasSession(conversationId, b.deviceId))) return 'mixed';
  return capable.every(bundleSupportsMedia) ? 'all' : 'messages';
}

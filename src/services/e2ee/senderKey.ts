/**
 * Group encryption — the sender-key scheme Signal and WhatsApp use.
 *
 * WHY NOT PAIRWISE
 * A group could be encrypted by running the 1:1 ratchet once per member, but
 * that is O(members) encryptions and O(members) ciphertexts for every single
 * message. In a 50-person group that is 50 copies of every photo. Sender keys
 * fix this: each member generates ONE key for their own outgoing messages,
 * distributes it once over the existing pairwise sessions, and afterwards
 * encrypts each message a single time.
 *
 *   senderKey        random chain key, per (group, sender)
 *   distribution     sent once to each member INSIDE a pairwise HC2 message
 *   each message     chain key ratchets forward one step, then encrypts
 *
 * The chain ratchets forward per message, so forward secrecy holds within a
 * sender's chain: a leaked key does not open earlier messages.
 *
 * MEMBERSHIP CHANGES
 * When someone LEAVES, every remaining member must rotate their sender key —
 * otherwise the departed member can still read everything sent afterwards,
 * because they hold the old chain key. `rotateSenderKey` exists for exactly
 * that, and the caller must invoke it on membership change.
 *
 * This replaces `deriveGroupMessageKey`, whose key came from the group id and
 * the member list — both public, both known to the server.
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes } from '@noble/hashes/utils.js';
import { type MMKV } from 'react-native-mmkv';
import { openSecureStore } from './secureStore';

import { b64, unb64 } from './identity';

const te = new TextEncoder();
const td = new TextDecoder();

export const SENDER_WIRE = 'HCG2:';

/**
 * Sending HCG2 is ON. It only ever takes effect through
 * `groupSenderKeys.sealGroupMessage`, which first hands the key to every
 * member device over pairwise HC2 and falls back to HCG1 unless every member
 * device publishes protocol >= 3.
 */
export const SENDER_KEY_SENDING_ENABLED = true;

let _store: MMKV | null = null;
function store(): MMKV {
  if (!_store) _store = openSecureStore('hopechat-e2ee-senderkeys-v1');
  return _store;
}

export type SenderKeyState = {
  /** Identifies this chain; a rotation mints a new one. */
  keyId: string;
  chainKey: string;
  counter: number;
};

/** What a member must be told so they can read our messages. */
export type SenderKeyDistribution = {
  groupId: string;
  senderUserId: string;
  keyId: string;
  chainKey: string;
  counter: number;
};

const ownKey = (groupId: string) => `own:${groupId}`;
const skippedKey = (groupId: string, senderUserId: string, keyId: string) =>
  `skip:${groupId}:${senderUserId}:${keyId}`;
/** Message keys kept for messages that arrive out of order (history loads newest first). */
const MAX_SKIPPED = 2000;
/** Furthest a message may sit ahead of the stored chain; stops a hostile counter spinning the CPU. */
const MAX_FORWARD = 2000;
const peerKey = (groupId: string, senderUserId: string, keyId: string) =>
  `peer:${groupId}:${senderUserId}:${keyId}`;

function step(chainKey: Uint8Array): [Uint8Array, Uint8Array] {
  const messageKey = hmac(sha256, chainKey, new Uint8Array([0x01]));
  const nextChain = hmac(sha256, chainKey, new Uint8Array([0x02]));
  return [nextChain, messageKey];
}

export function getOrCreateOwnSenderKey(groupId: string): SenderKeyState {
  try {
    const raw = store().getString(ownKey(groupId));
    if (raw) return JSON.parse(raw) as SenderKeyState;
  } catch {
    /* regenerate */
  }
  const state: SenderKeyState = {
    keyId: b64(randomBytes(8)).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12),
    chainKey: b64(randomBytes(32)),
    counter: 0,
  };
  store().set(ownKey(groupId), JSON.stringify(state));
  return state;
}

/**
 * Mint a NEW sender key. Must be called when a member leaves, or that member
 * keeps reading the group with the chain key they already hold.
 */
export function rotateSenderKey(groupId: string): SenderKeyState {
  const state: SenderKeyState = {
    keyId: b64(randomBytes(8)).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12),
    chainKey: b64(randomBytes(32)),
    counter: 0,
  };
  store().set(ownKey(groupId), JSON.stringify(state));
  return state;
}

/** The payload to send to each member over their pairwise HC2 session. */
export function buildDistribution(
  groupId: string,
  senderUserId: string,
): SenderKeyDistribution {
  const state = getOrCreateOwnSenderKey(groupId);
  return {
    groupId,
    senderUserId,
    keyId: state.keyId,
    chainKey: state.chainKey,
    counter: state.counter,
  };
}

/** True once a key from this sender chain is installed. */
export function hasPeerSenderKey(groupId: string, senderUserId: string, keyId: string): boolean {
  try {
    return store().getString(peerKey(groupId, senderUserId, keyId)) != null;
  } catch {
    return false;
  }
}

/**
 * Store a distribution received from another member. A chain already installed
 * is left alone: a replayed distribution must not wind it back.
 */
export function acceptDistribution(d: SenderKeyDistribution): void {
  try {
    if (hasPeerSenderKey(d.groupId, d.senderUserId, d.keyId)) return;
    store().set(
      peerKey(d.groupId, d.senderUserId, d.keyId),
      JSON.stringify({ keyId: d.keyId, chainKey: d.chainKey, counter: d.counter }),
    );
  } catch {
    /* best-effort */
  }
}

type Envelope = { k: string; s: string; n: number; b: string };

export function encryptGroupWithSenderKey(
  groupId: string,
  senderUserId: string,
  plaintext: string,
): string | null {
  try {
    const state = getOrCreateOwnSenderKey(groupId);
    // Install our own chain as a reader too, so this device can still open its
    // own messages if the plaintext cache misses (e.g. after a cache clear).
    acceptDistribution({ groupId, senderUserId, ...state });
    const [nextChain, messageKey] = step(unb64(state.chainKey));
    const nonce = randomBytes(24);
    const ct = xchacha20poly1305(messageKey, nonce).encrypt(te.encode(plaintext));
    const packed = new Uint8Array(nonce.length + ct.length);
    packed.set(nonce, 0);
    packed.set(ct, nonce.length);

    store().set(
      ownKey(groupId),
      JSON.stringify({ ...state, chainKey: b64(nextChain), counter: state.counter + 1 }),
    );

    const env: Envelope = {
      k: state.keyId,
      s: senderUserId,
      n: state.counter,
      b: b64(packed),
    };
    return SENDER_WIRE + btoa(JSON.stringify(env));
  } catch {
    return null;
  }
}

function readSkipped(k: string): Record<string, string> {
  try {
    const raw = store().getString(k);
    const v: unknown = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/**
 * Decrypt a group message.
 *
 * The chain only moves forward, so keys for messages we step past are kept
 * (bounded) and used when those messages turn up later: a thread loads its
 * newest page first and older pages after, so out-of-order is the normal case.
 *
 * `expectedSenderUserId` is who the server says sent the message. When given,
 * an envelope naming someone else is refused, so a member cannot repost
 * another member's ciphertext as their own.
 */
export function decryptGroupMessage(
  groupId: string,
  wire: string,
  expectedSenderUserId?: string,
): string | null {
  try {
    const env = JSON.parse(atob(wire.slice(SENDER_WIRE.length))) as Envelope;
    if (!env || typeof env.n !== 'number' || !env.s || !env.k) return null;
    if (expectedSenderUserId && String(env.s) !== String(expectedSenderUserId)) return null;
    const pk = peerKey(groupId, env.s, env.k);
    const raw = store().getString(pk);
    if (!raw) return null; // distribution not received yet
    const state = JSON.parse(raw) as SenderKeyState;
    const packed = unb64(env.b);
    const open = (mk: Uint8Array) =>
      td.decode(xchacha20poly1305(mk, packed.slice(0, 24)).decrypt(packed.slice(24)));

    const sk = skippedKey(groupId, env.s, env.k);
    if (env.n < state.counter) {
      const skipped = readSkipped(sk);
      const mk = skipped[String(env.n)];
      if (!mk) return null; // already used, or older than our key
      const pt = open(unb64(mk));
      delete skipped[String(env.n)];
      store().set(sk, JSON.stringify(skipped));
      return pt;
    }
    if (env.n - state.counter > MAX_FORWARD) return null;

    let chain = unb64(state.chainKey);
    let counter = state.counter;
    const newlySkipped: Record<string, string> = {};
    let messageKey: Uint8Array | null = null;
    while (counter <= env.n) {
      const [next, mk] = step(chain);
      if (counter === env.n) messageKey = mk;
      else newlySkipped[String(counter)] = b64(mk);
      chain = next;
      counter += 1;
    }
    if (!messageKey) return null;
    const pt = open(messageKey); // throws on a forged or corrupt body: nothing is saved

    if (Object.keys(newlySkipped).length > 0) {
      const merged = { ...readSkipped(sk), ...newlySkipped };
      const keys = Object.keys(merged).sort((a, b) => Number(a) - Number(b));
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_SKIPPED))) delete merged[k];
      store().set(sk, JSON.stringify(merged));
    }
    store().set(pk, JSON.stringify({ ...state, chainKey: b64(chain), counter }));
    return pt;
  } catch {
    return null;
  }
}

export function isSenderKeyEnvelope(content: string): boolean {
  return typeof content === 'string' && content.startsWith(SENDER_WIRE);
}

export function clearSenderKeys(): void {
  try {
    store().clearAll();
  } catch {
    /* best-effort */
  }
}

/**
 * Plaintext-cache id for a sender-key message. An edit keeps the message id but
 * carries a new envelope, so an edited message is cached per envelope: keyed by
 * id alone, every reader would keep showing the text from before the edit.
 */
export function senderKeyCacheId(messageId: string, wire: string, edited: boolean): string {
  return edited ? `${messageId}#${wire.slice(-24)}` : messageId;
}

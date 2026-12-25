/**
 * Group end-to-end encryption (HCG2): handing out sender keys, installing the
 * ones we receive, and deciding per message between HCG2 and the legacy HCG1.
 *
 * HOW A KEY TRAVELS
 *   1. Before sending into a group, we look up every member DEVICE
 *      (POST /e2ee/keys/batch — no one-time prekeys are claimed).
 *   2. Our sender key is sealed for each device we have not yet given the
 *      CURRENT key, inside a pairwise HC2 (X3DH + double ratchet) message, and
 *      posted to the server mailbox (POST /e2ee/sender-keys). The server stores
 *      one opaque ciphertext per recipient device and pings them by socket.
 *   3. A recipient device fetches its mailbox (GET /e2ee/sender-keys), opens
 *      each envelope, checks it really came from the member the server says,
 *      installs the key and acknowledges (POST /e2ee/sender-keys/ack).
 *
 * Pairwise sessions for this are DIRECTIONAL — we seal on `skd-out:<peer>` and
 * open on `skd-in:<peer>` — so two members handing each other keys at the same
 * moment never collide on one session.
 *
 * WHEN HCG2 IS USED
 *   - Every member has published keys and EVERY one of their devices reports
 *     protocol >= 3. Otherwise HCG1, so members on older store apps still read
 *     the group.
 *   - Once a group has used HCG2 (we sent it, or received a key for it), it
 *     never goes back to HCG1, whatever the directory says later. A device that
 *     suddenly appears without support is what a downgrade attack looks like.
 *     Devices that cannot receive a key are skipped instead.
 *
 * MEMBERSHIP
 *   - Join: the new member's devices are not in the "given the current key"
 *     set, so they receive it before our next message. They get the chain at
 *     its current position, so they cannot read anything sent before.
 *   - Leave/remove: if anyone we gave the current key to is no longer a member,
 *     the key is rotated before sending (as well as on `group:rekey`).
 */
import { DeviceEventEmitter } from 'react-native';
import { type MMKV } from 'react-native-mmkv';
import { openSecureStore } from './secureStore';

import { API_BASE_URL } from '../../config/env';
import { deviceId } from './identity';
import { decryptPairwise, encryptOneWay } from './secureMessaging';
import {
  acceptDistribution,
  buildDistribution,
  encryptGroupWithSenderKey,
  getOrCreateOwnSenderKey,
  rotateSenderKey,
  type SenderKeyDistribution,
} from './senderKey';
import { bundleSupportsMedia, bundleSupportsV2, type InitialMessageHeader, type PeerBundle } from './x3dh';

/** Protocol level that can read and write HCG2 group messages. */
export const GROUP_SENDER_KEY_PROTOCOL = 3;

export function bundleSupportsGroupV2(b: Pick<PeerBundle, 'protocol'>): boolean {
  return typeof b.protocol === 'number' && b.protocol >= GROUP_SENDER_KEY_PROTOCOL;
}

/** Emitted with `{ groupIds: string[] }` after new sender keys are installed. */
export const SENDER_KEYS_INSTALLED_EVENT = 'e2ee:senderkeys-installed';

const PAYLOAD_TAG = 'hcsk1';
/** How long a group's device list is trusted before it is looked up again. */
const DEVICE_CACHE_MS = 10_000;

let _store: MMKV | null = null;
function store(): MMKV {
  if (!_store) _store = openSecureStore('hopechat-e2ee-groupsk-v1');
  return _store;
}

const usedKey = (g: string) => `hcg2:${g}`;
const sentKey = (g: string, keyId: string) => `sent:${g}:${keyId}`;
const outConv = (peerUserId: string) => `skd-out:${peerUserId}`;
const inConv = (peerUserId: string) => `skd-in:${peerUserId}`;

/** True once this group has used HCG2. It never goes back. */
export function groupUsesSenderKeys(groupId: string): boolean {
  try {
    return store().getString(usedKey(groupId)) === '1';
  } catch {
    return false;
  }
}

export function markGroupSenderKeys(groupId: string): void {
  try {
    store().set(usedKey(groupId), '1');
  } catch {
    /* best-effort */
  }
}

function readSent(groupId: string, keyId: string): Set<string> {
  try {
    const raw = store().getString(sentKey(groupId, keyId));
    const v: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeSent(groupId: string, keyId: string, sent: Set<string>): void {
  try {
    store().set(sentKey(groupId, keyId), JSON.stringify([...sent]));
  } catch {
    /* best-effort */
  }
}

/** With the prekey: a phone that signed out and in again has a new one, and lost the group keys it was given. */
const target = (userId: string, b: Pick<PeerBundle, 'deviceId' | 'signedPreKeyId'>) => `${userId}|${b.deviceId}|${b.signedPreKeyId}`;

const headerKey = (peerUserId: string, devId: string) => `x:${peerUserId}:${devId}`;

function readHeader(peerUserId: string, devId: string): InitialMessageHeader | null {
  try {
    const raw = store().getString(headerKey(peerUserId, devId));
    return raw ? (JSON.parse(raw) as InitialMessageHeader) : null;
  } catch {
    return null;
  }
}

function auth(token: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token.replace(/^Bearer\s+/i, '').trim()}`,
  };
}

// ── Directory ───────────────────────────────────────────────────────────────

const deviceCache = new Map<string, { at: number; users: Record<string, PeerBundle[]> }>();

/** Forget cached device lists, e.g. after a membership change. */
export function invalidateGroupDevices(groupId?: string): void {
  if (groupId) deviceCache.delete(groupId);
  else deviceCache.clear();
}

/**
 * Every member's published devices, without claiming one-time prekeys.
 * Null when the lookup failed (network, or a server without the route).
 */
export async function fetchMemberDevices(
  token: string,
  userIds: string[],
): Promise<Record<string, PeerBundle[]> | null> {
  if (!token || userIds.length === 0) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/e2ee/keys/batch`, {
      method: 'POST',
      headers: auth(token),
      body: JSON.stringify({ userIds }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const users = json?.responseObject?.users;
    if (!users || typeof users !== 'object') return null;
    const out: Record<string, PeerBundle[]> = {};
    for (const uid of userIds) {
      const list = (users as Record<string, unknown>)[uid];
      out[uid] = Array.isArray(list) ? (list as PeerBundle[]) : [];
    }
    return out;
  } catch {
    return null;
  }
}

async function groupDevices(
  token: string,
  groupId: string,
  memberIds: string[],
): Promise<Record<string, PeerBundle[]> | null> {
  const hit = deviceCache.get(groupId);
  if (
    hit &&
    Date.now() - hit.at < DEVICE_CACHE_MS &&
    memberIds.every(m => m in hit.users) &&
    Object.keys(hit.users).length === memberIds.length
  ) {
    return hit.users;
  }
  const users = await fetchMemberDevices(token, memberIds);
  if (users) deviceCache.set(groupId, { at: Date.now(), users });
  return users;
}

// ── Sending ─────────────────────────────────────────────────────────────────

export type GroupSealDecision = 'hcg2' | 'hcg1' | 'refuse';

/**
 * Make sure every current member device holds our current sender key, and say
 * which scheme the next message must use.
 *
 *   hcg2    keys are out; seal with the sender key
 *   hcg1    group not ready for HCG2 (and never used it): use the legacy key
 *   refuse  group already uses HCG2 but keys could not be delivered: do not send
 */
export async function ensureGroupSenderKey(
  token: string,
  groupId: string,
  myUserId: string,
  memberIdsIn: string[],
): Promise<GroupSealDecision> {
  const used = groupUsesSenderKeys(groupId);
  const fallback: GroupSealDecision = used ? 'refuse' : 'hcg1';
  const memberIds = [...new Set([...memberIdsIn.map(String).filter(Boolean), myUserId])];
  if (!token || !groupId || !myUserId || memberIds.length < 2) return fallback;

  const devices = await groupDevices(token, groupId, memberIds);
  if (!devices) return fallback;

  const capable = memberIds.every(
    uid => (devices[uid]?.length ?? 0) > 0 && devices[uid]!.every(bundleSupportsGroupV2),
  );
  if (!capable && !used) return 'hcg1';

  // Someone holding the current key has left: rotate so they cannot read on.
  let state = getOrCreateOwnSenderKey(groupId);
  const members = new Set(memberIds);
  const sentBefore = readSent(groupId, state.keyId);
  if ([...sentBefore].some(t => !members.has(t.split('|')[0]!))) {
    state = rotateSenderKey(groupId);
  }
  const sent = readSent(groupId, state.keyId);

  const me = deviceId();
  const distribution: SenderKeyDistribution = buildDistribution(groupId, myUserId);
  const payload = JSON.stringify({
    t: PAYLOAD_TAG,
    g: groupId,
    s: myUserId,
    d: me,
    k: distribution.keyId,
    c: distribution.chainKey,
    n: distribution.counter,
  });

  const items: Array<{ userId: string; deviceId: string; ciphertext: string }> = [];
  for (const uid of memberIds) {
    for (const bundle of devices[uid] ?? []) {
      if (uid === myUserId && bundle.deviceId === me) continue;
      if (sent.has(target(uid, bundle))) continue;
      // HCG2 needs a pairwise HC2 session to carry the key. Only reachable in
      // a group that already uses HCG2 (the capability check above would have
      // kept a new group on HCG1); such a device is skipped, not waited for.
      if (!bundleSupportsV2(bundle)) continue;
      const sealed = encryptOneWay(outConv(uid), bundle, payload, readHeader(uid, bundle.deviceId));
      if (sealed?.header) {
        try {
          store().set(headerKey(uid, bundle.deviceId), JSON.stringify(sealed.header));
        } catch {
          /* best-effort */
        }
      }
      const wire = sealed?.wire;
      if (!wire) {
        // Bad prekey signature or ratchet failure. Never send to a group some
        // members cannot read unless the group is already committed to HCG2.
        if (!used) return 'hcg1';
        continue;
      }
      items.push({ userId: uid, deviceId: bundle.deviceId, ciphertext: wire });
    }
  }

  if (items.length > 0) {
    for (let i = 0; i < items.length; i += 500) {
      const chunk = items.slice(i, i + 500);
      let ok = false;
      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/e2ee/sender-keys`, {
          method: 'POST',
          headers: auth(token),
          body: JSON.stringify({ groupId, senderDeviceId: me, items: chunk }),
        });
        ok = res.ok;
      } catch {
        ok = false;
      }
      if (!ok) return fallback;
      for (const it of chunk) {
        const b = devices[it.userId]?.find(d => d.deviceId === it.deviceId);
        if (b) sent.add(target(it.userId, b));
      }
      writeSent(groupId, state.keyId, sent);
    }
  }

  markGroupSenderKeys(groupId);
  return 'hcg2';
}

export type GroupSealResult =
  | { kind: 'sealed'; wire: string }
  | { kind: 'legacy' }
  | { kind: 'refuse' };

/** One call for every group send path (text, media, edits). */
export async function sealGroupMessage(
  token: string,
  groupId: string,
  myUserId: string,
  memberIds: string[],
  plaintext: string,
): Promise<GroupSealResult> {
  const decision = await ensureGroupSenderKey(token, groupId, myUserId, memberIds);
  if (decision === 'refuse') return { kind: 'refuse' };
  if (decision === 'hcg1') return { kind: 'legacy' };
  const wire = encryptGroupWithSenderKey(groupId, myUserId, plaintext);
  return wire ? { kind: 'sealed', wire } : { kind: 'refuse' };
}

/** Every member's every phone opens encrypted files, and this group's messages are end-to-end encrypted. */
export async function groupSupportsMedia(token: string, groupId: string, myUserId: string, memberIds: string[]): Promise<boolean> {
  return (await groupEncryption(token, groupId, myUserId, memberIds)) === 'all';
}

/** What is end-to-end encrypted in this group now. `null`: could not find out (no connection). */
export async function groupEncryption(
  token: string, groupId: string, myUserId: string, memberIds: string[],
): Promise<'all' | 'messages' | 'none' | null> {
  const decision = await ensureGroupSenderKey(token, groupId, myUserId, memberIds);
  if (decision === 'refuse') return null;
  const ids = [...new Set([...memberIds.map(String).filter(Boolean), myUserId])];
  const devices = await groupDevices(token, groupId, ids);
  if (decision === 'hcg1') return devices ? 'none' : null;
  return devices && ids.every(uid => (devices[uid]?.length ?? 0) > 0 && devices[uid]!.every(bundleSupportsMedia)) ? 'all' : 'messages';
}

/** A member left or was removed (server `group:rekey`): next send rotates and redistributes. */
export function onGroupMembershipChanged(groupId: string): void {
  invalidateGroupDevices(groupId);
}

// ── Receiving ───────────────────────────────────────────────────────────────

type MailboxItem = {
  id: number;
  groupId: string;
  senderUserId: string;
  senderDeviceId: string;
  ciphertext: string;
};

type Payload = { t: string; g: string; s: string; d: string; k: string; c: string; n: number };

function parsePayload(text: string): Payload | null {
  try {
    const p = JSON.parse(text) as Payload;
    if (
      p?.t !== PAYLOAD_TAG ||
      typeof p.g !== 'string' ||
      typeof p.s !== 'string' ||
      typeof p.d !== 'string' ||
      typeof p.k !== 'string' ||
      typeof p.c !== 'string' ||
      typeof p.n !== 'number'
    ) {
      return null;
    }
    return p;
  } catch {
    return null;
  }
}

/**
 * Open one mailbox item and install the key it carries.
 *
 * `identityOf` returns the identity key the directory lists for the sender's
 * device; when the envelope starts a new session its X3DH identity must match,
 * or a server could slip in its own key under a member's name.
 *
 * Returns the group id on success; 'drop' for an item that can never open
 * (acknowledge it); 'retry' when the identity could not be checked right now.
 */
export async function installSenderKeyItem(
  item: MailboxItem,
  identityOf: (userId: string, deviceId: string) => Promise<string | null | undefined>,
): Promise<string | 'drop' | 'retry'> {
  const opened = decryptPairwise(inConv(item.senderUserId), item.senderDeviceId, item.ciphertext);
  if (!opened) return 'drop';
  if (opened.x) {
    const known = await identityOf(item.senderUserId, item.senderDeviceId);
    if (known === undefined) return 'retry';
    if (!known || known !== opened.x.identityKey) return 'drop';
  }
  const p = parsePayload(opened.plaintext);
  // The payload must agree with what the server authenticated.
  if (!p || p.g !== String(item.groupId) || p.s !== String(item.senderUserId) || p.d !== item.senderDeviceId) {
    return 'drop';
  }
  acceptDistribution({ groupId: p.g, senderUserId: p.s, keyId: p.k, chainKey: p.c, counter: p.n });
  markGroupSenderKeys(p.g);
  return p.g;
}

let syncing: Promise<string[]> | null = null;
let lastMissSync = 0;

/**
 * Fetch, open and install every pending sender key for this device, then
 * acknowledge them. Safe to call often: concurrent calls share one run.
 * Resolves with the groups that received a key.
 */
export function syncSenderKeys(token: string): Promise<string[]> {
  if (!token) return Promise.resolve([]);
  if (syncing) return syncing;
  syncing = (async () => {
    const installed = new Set<string>();
    const identities = new Map<string, Record<string, PeerBundle[]> | null>();
    const identityOf = async (userId: string, devId: string) => {
      if (!identities.has(userId)) identities.set(userId, await fetchMemberDevices(token, [userId]));
      const users = identities.get(userId);
      if (!users) return undefined; // lookup failed: try again later
      return users[userId]?.find(b => b.deviceId === devId)?.identityKey ?? null;
    };
    try {
      for (let round = 0; round < 10; round++) {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/e2ee/sender-keys?deviceId=${encodeURIComponent(deviceId())}`,
          { headers: auth(token) },
        );
        if (!res.ok) break;
        const json = await res.json();
        const items: MailboxItem[] = Array.isArray(json?.responseObject?.items) ? json.responseObject.items : [];
        if (items.length === 0) break;
        const ack: number[] = [];
        for (const item of items) {
          const r = await installSenderKeyItem(item, identityOf);
          if (r === 'retry') continue;
          ack.push(item.id);
          if (r !== 'drop') installed.add(r);
        }
        if (ack.length > 0) {
          await fetch(`${API_BASE_URL}/api/v1/e2ee/sender-keys/ack`, {
            method: 'POST',
            headers: auth(token),
            body: JSON.stringify({ ids: ack }),
          }).catch(() => undefined);
        }
        // Nothing acknowledged means the same items would come back: stop.
        if (ack.length === 0 || !json?.responseObject?.more) break;
      }
    } catch (e) {
      console.warn('[e2ee] syncSenderKeys', e);
    }
    const groupIds = [...installed];
    if (groupIds.length > 0) DeviceEventEmitter.emit(SENDER_KEYS_INSTALLED_EVENT, { groupIds });
    return groupIds;
  })().finally(() => {
    syncing = null;
  });
  return syncing;
}

/**
 * A group message we cannot open yet usually means its key is still in our
 * mailbox. Fetch it, at most every few seconds however many messages miss.
 */
export function syncSenderKeysOnMiss(token: string): void {
  const now = Date.now();
  if (now - lastMissSync < 5_000) return;
  lastMissSync = now;
  void syncSenderKeys(token);
}

export function clearGroupSenderKeyState(): void {
  try {
    store().clearAll();
  } catch {
    /* best-effort */
  }
  deviceCache.clear();
}

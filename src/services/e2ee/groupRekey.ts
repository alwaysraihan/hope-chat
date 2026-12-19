/**
 * Group sender-key rekey.
 *
 * A removed member still holds our sender chain key, so they could read every
 * later message. Whenever the roster LOSES someone (or the server says the
 * group's key epoch moved) we mint a new sender key. Two triggers, same effect:
 *
 *  - `handleGroupRekeyEvent`      server push (epoch bump / `group:rekey`)
 *  - `handleGroupMembersObserved` local detection: diff against the last roster
 *
 * Both are idempotent per (group, epoch / roster), so a push plus a local diff
 * for the same removal rotates once. The new key reaches remaining members via
 * the normal distribution step (`buildDistribution` reads the rotated key).
 */
import { createMMKV, type MMKV } from 'react-native-mmkv';

import { rotateSenderKey } from './senderKey';

let _store: MMKV | null = null;
function store(): MMKV {
  if (!_store) _store = createMMKV({ id: 'hopechat-e2ee-grouprekey-v1' });
  return _store;
}

const rosterK = (g: string) => `roster:${g}`;
const epochK = (g: string) => `epoch:${g}`;

function readRoster(groupId: string): string[] | null {
  try {
    const raw = store().getString(rosterK(groupId));
    const v: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;
  } catch {
    return null;
  }
}

/** Server-pushed rekey. `epoch` is the group's new key epoch (monotonic). */
export function handleGroupRekeyEvent(groupId: string, epoch?: number | null): boolean {
  if (!groupId) return false;
  if (typeof epoch === 'number') {
    const seen = store().getNumber(epochK(groupId));
    if (seen != null && epoch <= seen) return false; // already handled
    store().set(epochK(groupId), epoch);
  }
  rotateSenderKey(groupId);
  return true;
}

/**
 * Call with the current roster each time it is learned. The first observation
 * only records a baseline. Returns true when a rotation happened.
 */
export function handleGroupMembersObserved(groupId: string, memberIds: string[]): boolean {
  if (!groupId || memberIds.length === 0) return false;
  const prev = readRoster(groupId);
  try {
    store().set(rosterK(groupId), JSON.stringify([...new Set(memberIds)]));
  } catch {
    /* best-effort */
  }
  if (!prev) return false;
  const now = new Set(memberIds);
  const removed = prev.some(id => !now.has(id));
  if (!removed) return false;
  rotateSenderKey(groupId);
  return true;
}

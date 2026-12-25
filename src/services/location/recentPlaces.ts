/** Places this person has sent before, kept on this phone only. Wiped on logout. */
import { createMMKV } from 'react-native-mmkv';
import { distanceMeters, type LatLng } from './geo';

export type SharedPlace = { lat: number; lng: number; name: string; count: number; at: number };

const KEY = 'places';
const MAX = 40;
/** Sending from the same building twice is one place. */
const SAME_METERS = 80;
export const NEARBY_METERS = 3_000;

let store: ReturnType<typeof createMMKV> | null = null;
const kv = () => (store ??= createMMKV({ id: 'hc-shared-places' }));

function all(): SharedPlace[] {
  try {
    const list = JSON.parse(kv().getString(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function rememberPlace(c: LatLng, name: string, now = Date.now()): void {
  const list = all();
  const old = list.find(p => distanceMeters(p, c) < SAME_METERS);
  const next: SharedPlace = { lat: c.lat, lng: c.lng, name: name.slice(0, 80), count: (old?.count ?? 0) + 1, at: now };
  try {
    kv().set(KEY, JSON.stringify([next, ...list.filter(p => p !== old)].slice(0, MAX)));
  } catch { /* only a convenience */ }
}

/** The most used first. With a position only those close to it; without one, the ones used last. */
export function sharedNearby(at: LatLng | null, limit = 3): SharedPlace[] {
  const list = all();
  if (!at) return list.sort((a, b) => b.at - a.at).slice(0, limit);
  return list.filter(p => distanceMeters(p, at) <= NEARBY_METERS).sort((a, b) => b.count - a.count || b.at - a.at).slice(0, limit);
}

export function clearSharedPlaces(): void {
  try { kv().clearAll(); } catch { /* best effort */ }
}

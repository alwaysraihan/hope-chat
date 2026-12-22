/**
 * Place names for location cards, from the PHONE'S OWN geocoder (iOS CLGeocoder, Android Geocoder), so no
 * third-party map service of ours ever sees a position. Native side: HopeChatGeocoder.
 */
import { NativeModules } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

/** The address fields the native module returns (CLPlacemark / android.location.Address). */
export type Placemark = {
  name?: string; thoroughfare?: string; subThoroughfare?: string; subLocality?: string; locality?: string;
  subAdministrativeArea?: string; administrativeArea?: string; country?: string;
};

export const GEOCODE_TIMEOUT_MS = 4000;
const RETRY_AFTER_MS = 60_000;
const MAX_STORED = 300;

/** 4 decimals is about 11 m: the same spot shares one lookup. */
export const geocodeKey = (lat: number, lng: number): string => `${(lat || 0).toFixed(4)},${(lng || 0).toFixed(4)}`;

const clean = (s?: string): string => String(s ?? '').replace(/\s+/g, ' ').trim();
/** "Unnamed Road", bare house numbers and Google plus codes ("QC8M+2X") say nothing to a person. */
const useful = (s: string): boolean =>
  !!s && !/^unnamed\b/i.test(s) && !/^[\d\s\-/#,.]+$/.test(s) && !/^[23456789CFGHJMPQRVWX]{4,}\+[23456789CFGHJMPQRVWX]{2,}/i.test(s);

/** "Road 27, Dhaka": the nearest meaningful part, then the town. Null when nothing is usable. */
export function formatPlace(p: Placemark | null | undefined): string | null {
  if (!p) return null;
  const first = (...v: Array<string | undefined>) => v.map(clean).find(useful) ?? '';
  const near = first(p.thoroughfare, p.subLocality, p.name);
  const town = first(p.locality, p.subAdministrativeArea, p.administrativeArea, p.country);
  const out = near && town && near.toLowerCase() !== town.toLowerCase() ? `${near}, ${town}` : near || town;
  return out ? out.slice(0, 80) : null;
}

let store: ReturnType<typeof createMMKV> | null = null;
const kv = () => (store ??= createMMKV({ id: 'hopechat-geocode-v1' }));
const memory = new Map<string, string>();
const failedAt = new Map<string, number>();
const inFlight = new Map<string, Promise<string | null>>();

/** The name if already known, without asking the geocoder. */
export function cachedPlaceName(lat: number, lng: number): string | null {
  const key = geocodeKey(lat, lng);
  const hit = memory.get(key);
  if (hit) return hit;
  try {
    const saved = kv().getString(key);
    if (saved) { memory.set(key, saved); return saved; }
  } catch { /* cache is best-effort */ }
  return null;
}

function remember(key: string, name: string) {
  memory.set(key, name);
  try {
    if (kv().getAllKeys().length >= MAX_STORED) kv().clearAll();
    kv().set(key, name);
  } catch { /* cache is best-effort */ }
}

/** Wipe on logout: the cache says where this account's chats have been. */
export function clearGeocodeCache(): void {
  memory.clear();
  failedAt.clear();
  try { kv().clearAll(); } catch { /* best-effort */ }
}

async function lookup(lat: number, lng: number): Promise<string | null> {
  const native = NativeModules.HopeChatGeocoder as { reverseGeocode?: (lat: number, lng: number) => Promise<Placemark | null> } | undefined;
  if (!native?.reverseGeocode) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), GEOCODE_TIMEOUT_MS); });
    return formatPlace(await Promise.race([native.reverseGeocode(lat, lng), timeout]));
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Place name for a position, or null (offline, no geocoder, timeout). Never throws. */
export function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return Promise.resolve(null);
  const known = cachedPlaceName(lat, lng);
  if (known) return Promise.resolve(known);
  const key = geocodeKey(lat, lng);
  const running = inFlight.get(key);
  if (running) return running;
  // Both platforms rate-limit the geocoder, so a failure is not retried straight away.
  if (Date.now() - (failedAt.get(key) ?? -RETRY_AFTER_MS) < RETRY_AFTER_MS) return Promise.resolve(null);
  const job = lookup(lat, lng).then(name => {
    inFlight.delete(key);
    if (name) remember(key, name);
    else failedAt.set(key, Date.now());
    return name;
  });
  inFlight.set(key, job);
  return job;
}

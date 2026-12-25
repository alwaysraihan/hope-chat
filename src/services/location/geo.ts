/** Pure location helpers: message text, distance and throttling, tile math, expiry, position encryption. */
import { randomBytes } from '@noble/hashes/utils.js';
import { decryptMessagePayload, encryptMessagePayload } from '../e2ee/conversationCrypto';

export type LatLng = { lat: number; lng: number; accuracy?: number };

/**
 * Raster tiles. tile.openstreetmap.org is fine for light use only (policy: identify the app, show attribution,
 * no bulk fetching). For real production traffic point MAP_TILE_URL at a tile provider and set MAP_ATTRIBUTION
 * to what it requires. The attribution must stay visible on every map, full size or preview: the tile policy forbids
 * covering it or putting it behind a button. It may be quiet, so it is small text without a box.
 */
export const MAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const MAP_ATTRIBUTION = '© OpenStreetMap';
export const TILE_HEADERS = { 'User-Agent': 'HopeChat/1.0 (mobile chat app)', Referer: 'https://hopenity.com/' };

const valid = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
const fix = (n: number) => n.toFixed(5);

/* ───────── Message text ───────── */

/**
 * A location travels inside the normal (encrypted) message content, so older apps show a map link.
 * Live shares add "#k=…": the key that encrypts this share's position updates. A chosen place adds its name as
 * "&q=…", which map apps show on the pin.
 */
export function locationText(c: LatLng, live = false, key?: string | null, name?: string | null): string {
  const head = `\u{1F4CD} ${live ? 'Live location' : 'Location'}: https://maps.apple.com/?ll=${fix(c.lat)},${fix(c.lng)}`;
  const label = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (label && !live) {
    try { return `${head}&q=${encodeURIComponent([...label].slice(0, 80).join(''))}`; } catch { /* a broken character: no name */ }
  }
  return key ? `${head}\n#k=${key}` : head;
}

const LOCATION_RE = /^\u{1F4CD} (Live location|Location): https:\/\/maps\.apple\.com\/\?ll=(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)(?:&q=([^\s&#]{1,1000}))?(?:\n#k=([A-Za-z0-9_-]{43}))?$/u;

/** Only a message that is exactly a location; ordinary text that merely contains a maps link is left alone. */
export function parseLocationText(text: unknown): (LatLng & { live: boolean; key: string | null; name?: string }) | null {
  const m = typeof text === 'string' ? LOCATION_RE.exec(text.trim()) : null;
  if (!m) return null;
  const lat = Number(m[2]);
  const lng = Number(m[3]);
  if (!valid(lat, lng)) return null;
  let name = '';
  try { name = decodeURIComponent(m[4] ?? '').replace(/\s+/g, ' ').trim().slice(0, 80); } catch { /* shown without a name */ }
  return { lat, lng, live: m[1] === 'Live location', key: m[5] ?? null, ...(name ? { name } : {}) };
}

/** Asks the other person for their location. Plain words, so older apps and notifications read well too. */
export const LOCATION_REQUEST_TEXT = '\u{1F4CD} Location request: please share your location';
export const isLocationRequest = (text: unknown): boolean => typeof text === 'string' && text.trim() === LOCATION_REQUEST_TEXT;

/** One line for lists, quotes, pins and search. Null: not a location. Never coordinates or a link. */
export function locationLabel(text: unknown): string | null {
  if (isLocationRequest(text)) return '\u{1F4CD} Location request';
  const place = parseLocationText(text);
  if (!place) return null;
  return place.live ? '\u{1F4CD} Live location' : `\u{1F4CD} ${place.name ?? 'Location'}`;
}

/* ───────── Position updates (end-to-end encrypted with the share's own key) ───────── */

const toB64Url = (u8: Uint8Array) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), ch => ch.charCodeAt(0));

export const newShareKey = (): string => toB64Url(randomBytes(32));

export function sealPosition(c: LatLng, shareId: string, key: string): string {
  return encryptMessagePayload(JSON.stringify({ s: shareId, a: c.lat, o: c.lng, c: c.accuracy }), fromB64Url(key));
}

/**
 * Read a `location:update`. With a key (encrypted chat) only ciphertext for THIS share is accepted, so plain
 * coordinates injected on the way are ignored.
 */
export function openPosition(e: { shareId: string; ciphertext?: unknown; lat?: unknown; lng?: unknown }, key: string | null): LatLng | null {
  let lat: number;
  let lng: number;
  let accuracy: unknown;
  if (key) {
    if (typeof e.ciphertext !== 'string') return null;
    try {
      const plain = decryptMessagePayload(e.ciphertext, fromB64Url(key));
      const p = plain ? JSON.parse(plain) : null;
      if (!p || p.s !== e.shareId) return null;
      lat = p.a; lng = p.o; accuracy = p.c;
    } catch {
      return null;
    }
  } else {
    if (e.lat == null || e.lng == null) return null;
    lat = Number(e.lat); lng = Number(e.lng);
  }
  return valid(lat, lng) ? { lat, lng, accuracy: typeof accuracy === 'number' ? accuracy : undefined } : null;
}

/* ───────── Throttling ───────── */

export function distanceMeters(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const MOVE_METERS = 25;
export const MIN_SEND_GAP_MS = 10_000;
export const HEARTBEAT_MS = 45_000;

/** Send when first, when moved more than 25 m (at most every 10 s), or as a heartbeat. */
export function shouldSendUpdate(last: { at: number; pos: LatLng } | null, pos: LatLng, now: number): boolean {
  if (!last) return true;
  const gap = now - last.at;
  if (gap >= HEARTBEAT_MS) return true;
  return gap >= MIN_SEND_GAP_MS && distanceMeters(last.pos, pos) > MOVE_METERS;
}

/* ───────── Expiry ───────── */

/** `meta.expiresAt` is an ISO string from the server (numbers in sample data). */
export function parseTime(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/**
 * Has a share ended? `list` is the server's active shares for the chat, or null if not loaded. A list only counts
 * against a share when it was fetched a few seconds after the share began.
 */
export function liveEnded(args: {
  now: number;
  expiresAt: number | null;
  startedAt: number | null;
  stopped: boolean;
  list: { fetchedAt: number; has: boolean } | null;
}): boolean {
  const { now, expiresAt, startedAt, stopped, list } = args;
  if (stopped || expiresAt == null || now >= expiresAt) return true;
  return !!list && !list.has && startedAt != null && list.fetchedAt > startedAt + 10_000;
}

export function formatClock(ms: number, lang: 'en' | 'bn'): string {
  return new Date(ms).toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', { hour: 'numeric', minute: '2-digit' });
}

/* ───────── Static map tiles ───────── */

export type Tile = { key: string; uri: string; left: number; top: number };

/** Tiles covering a width x height view centred on a point; `size` is the drawn size of one 256 px tile. */
export function tileLayout(c: LatLng, zoom: number, width: number, height: number, size = 192, template = MAP_TILE_URL): Tile[] {
  const n = 2 ** zoom;
  const lat = Math.max(-85.0511, Math.min(85.0511, c.lat));
  const sin = Math.sin((lat * Math.PI) / 180);
  const x = ((c.lng + 180) / 360) * n * size;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n * size;
  const left = x - width / 2;
  const top = y - height / 2;
  const out: Tile[] = [];
  for (let tx = Math.floor(left / size); tx * size < left + width; tx++) {
    for (let ty = Math.floor(top / size); ty * size < top + height; ty++) {
      if (ty < 0 || ty >= n) continue;
      const wx = ((tx % n) + n) % n;
      out.push({
        key: `${tx}:${ty}`,
        uri: template.replace('{z}', String(zoom)).replace('{x}', String(wx)).replace('{y}', String(ty)),
        left: tx * size - left,
        top: ty * size - top,
      });
    }
  }
  return out;
}

/* ───────── Open in Maps ───────── */

export const appleMapsUrl = (c: LatLng, name: string) => `https://maps.apple.com/?ll=${fix(c.lat)},${fix(c.lng)}&q=${encodeURIComponent(name)}`;
export const googleMapsUrl = (c: LatLng) => `https://www.google.com/maps/search/?api=1&query=${fix(c.lat)},${fix(c.lng)}`;

/* ───────── Messages from the map WebView ───────── */

export type MapMessage = { type: 'ready' } | { type: 'error' } | { type: 'drag' } | { type: 'moved'; lat: number; lng: number } | { type: 'place'; index: number };

/** The page is not trusted: anything but these five exact shapes is dropped. */
export function parseMapMessage(data: unknown): MapMessage | null {
  if (typeof data !== 'string' || data.length > 200) return null;
  try {
    const m = JSON.parse(data);
    if (m?.type === 'ready' || m?.type === 'error' || m?.type === 'drag') return { type: m.type };
    if (m?.type === 'moved' && typeof m.lat === 'number' && typeof m.lng === 'number' && valid(m.lat, m.lng)) {
      return { type: 'moved', lat: m.lat, lng: m.lng };
    }
    if (m?.type === 'place' && Number.isInteger(m.index) && m.index >= 0 && m.index < 50) return { type: 'place', index: m.index };
  } catch { /* not JSON */ }
  return null;
}

export type LocateFailure = 'denied' | 'blocked' | 'off' | 'timeout';

/**
 * Why a position request failed. Codes: 1 refused, 2 no position available, 3 timed out. Code 2 usually only means
 * there is no fix yet; it means location services are off only when the native message says so (Android has no
 * provider to ask). iPhone reports services that are off as refused.
 */
export function locateFailure(code: number | undefined, message: string | undefined, os: string): LocateFailure {
  if (code === 1) return os === 'ios' ? 'blocked' : 'denied';
  const off = /no location provider|FusedLocationProvider\/settings|location services disabled/i;
  return code === 2 && off.test(message ?? '') ? 'off' : 'timeout';
}

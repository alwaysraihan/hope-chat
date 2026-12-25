/** Places to offer on the share-location screen: sent before and close by, then what the server knows around here. */
import { v2Request } from '../v2/v2Http';
import { distanceMeters, type LatLng } from './geo';
import { sharedNearby, type Area } from './recentPlaces';

export type PlaceType = 'school' | 'hospital' | 'restaurant' | 'worship' | 'shopping' | 'park' | 'transport' | 'landmark' | 'other';
export type Suggestion = { id: string; name: string; nameBn?: string; lat: number; lng: number; type: PlaceType | 'before'; meters: number | null };
export type SuggestionSource = 'device' | 'account' | 'ip' | 'none';
/** `center`: where the map opens without a position. `exact`: the point itself was given, not worked out from the places. */
export type Suggestions = { source: SuggestionSource; places: Suggestion[]; center?: Area & { exact: boolean } };

/** Before anything is known: Bangladesh as a whole. */
export const WIDE_AREA: Area = { lat: 23.8, lng: 90.4, radiusKm: 300 };
/** The map zoom that shows about this far on each side. */
export const zoomFor = (radiusKm: number) => (radiusKm <= 2 ? 15 : radiusKm <= 5 ? 13 : radiusKm <= 10 ? 11 : radiusKm <= 20 ? 10 : radiusKm <= 50 ? 9 : 6);

function centerOf(data: any, places: Suggestion[]): Suggestions['center'] {
  const c = data?.center;
  if (typeof c?.lat === 'number' && typeof c.lng === 'number' && Math.abs(c.lat) <= 90 && Math.abs(c.lng) <= 180) {
    return { lat: c.lat, lng: c.lng, radiusKm: Number(c.radiusKm) || 10, exact: true };
  }
  if (!places.length) return undefined;
  // A server that does not send the point yet: the middle of its places.
  const mid = { lat: places.reduce((n, p) => n + p.lat, 0) / places.length, lng: places.reduce((n, p) => n + p.lng, 0) / places.length };
  return { ...mid, radiusKm: Math.max(2, ...places.map(p => distanceMeters(mid, p) / 1000)), exact: false };
}

export const MAX_SUGGESTIONS = 8;
/** The server is told the area, about 500 m wide, never the exact position. */
export const areaOf = (c: LatLng) => {
  const snap = (n: number) => Number((Math.round(n / 0.005) * 0.005).toFixed(3));
  return { lat: snap(c.lat), lng: snap(c.lng) };
};

const TYPES: PlaceType[] = ['school', 'hospital', 'restaurant', 'worship', 'shopping', 'park', 'transport', 'landmark', 'other'];

export function readServerPlaces(data: any, me: LatLng | null): Suggestions {
  const source: SuggestionSource = ['device', 'account', 'ip'].includes(data?.source) ? data.source : 'none';
  const rows: any[] = Array.isArray(data?.places) ? data.places : [];
  const places = rows.flatMap((p): Suggestion[] => {
    if (typeof p?.name !== 'string' || !p.name.trim() || typeof p.lat !== 'number' || typeof p.lng !== 'number') return [];
    return [{
      id: String(p.id), name: p.name.slice(0, 80), ...(typeof p.nameBn === 'string' ? { nameBn: p.nameBn.slice(0, 80) } : {}),
      lat: p.lat, lng: p.lng, type: TYPES.includes(p.type) ? p.type : 'other', meters: me ? distanceMeters(me, p) : null,
    }];
  });
  const center = source === 'account' || source === 'ip' ? centerOf(data, places) : undefined;
  return { source, places, ...(center ? { center } : {}) };
}

/** Earlier places first; a server place that is the same spot is not listed twice. */
export function mergeSuggestions(before: Suggestion[], found: Suggestion[]): Suggestion[] {
  const rest = found.filter(p => !before.some(b => distanceMeters(b, p) < 60));
  return [...before, ...rest].slice(0, MAX_SUGGESTIONS);
}

export const placesBefore = (me: LatLng | null): Suggestion[] =>
  sharedNearby(me).map(p => ({ id: `before:${p.lat},${p.lng}`, name: p.name, lat: p.lat, lng: p.lng, type: 'before', meters: me ? distanceMeters(me, p) : null }));

/** `me` null: the server goes by the account's saved location, then by the connection's city. Never throws. */
export async function loadSuggestions(me: LatLng | null): Promise<Suggestions> {
  const r = await v2Request('POST', '/api/v2/places/suggest', me ? areaOf(me) : {});
  const found: Suggestions = r.ok ? readServerPlaces(r.data, me) : { source: 'none', places: [] };
  return { ...found, places: mergeSuggestions(placesBefore(me), found.places) };
}

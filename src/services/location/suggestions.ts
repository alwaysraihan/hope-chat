/** Places to offer on the share-location screen: sent before and close by, then what the server knows around here. */
import { v2Request } from '../v2/v2Http';
import { distanceMeters, type LatLng } from './geo';
import { sharedNearby } from './recentPlaces';

export type PlaceType = 'school' | 'hospital' | 'restaurant' | 'worship' | 'shopping' | 'park' | 'transport' | 'landmark' | 'other';
export type Suggestion = { id: string; name: string; nameBn?: string; lat: number; lng: number; type: PlaceType | 'before'; meters: number | null };
export type SuggestionSource = 'device' | 'account' | 'ip' | 'none';
export type Suggestions = { source: SuggestionSource; places: Suggestion[] };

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
  return { source, places };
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
  const found = r.ok ? readServerPlaces(r.data, me) : { source: 'none' as const, places: [] };
  return { source: found.source, places: mergeSuggestions(placesBefore(me), found.places) };
}

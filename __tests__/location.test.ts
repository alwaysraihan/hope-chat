jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const m = new Map<string, string>();
    return { getString: (k: string) => m.get(k), set: (k: string, v: string) => m.set(k, v), getBoolean: () => false, clearAll: () => m.clear(), getAllKeys: () => [...m.keys()] };
  },
}));

import {
  HEARTBEAT_MS, MIN_SEND_GAP_MS, distanceMeters, liveEnded, locationText, newShareKey, openPosition,
  locateFailure, parseLocationText, parseMapMessage, parseTime, sealPosition, shouldSendUpdate, tileLayout,
  LOCATION_REQUEST_TEXT, isLocationRequest,
} from '../src/services/location/geo';
import { visibleText } from '../src/services/visibleText';
import { clearSharedPlaces, lastArea, rememberArea, rememberPlace, sharedNearby } from '../src/services/location/recentPlaces';
import { areaOf, mergeSuggestions, placesBefore, readServerPlaces, zoomFor } from '../src/services/location/suggestions';
import { LIVE_PLANS, customPlan } from '../src/services/v2/interactive';
import { isMapPage, mapHtml, photoUrl } from '../src/services/location/mapHtml';
import { mapApiMessageToTimeline } from '../src/services/chatMessagePreview';

const dhaka = { lat: 23.8103, lng: 90.4125 };

describe('location message text', () => {
  it('round-trips one-time and live, with the key', () => {
    expect(parseLocationText(locationText(dhaka))).toEqual({ ...dhaka, live: false, key: null });
    const key = newShareKey();
    expect(parseLocationText(locationText(dhaka, true, key))).toEqual({ ...dhaka, live: true, key });
  });
  it('leaves ordinary text and bad coordinates alone', () => {
    expect(parseLocationText('see https://maps.apple.com/?ll=1,2')).toBeNull();
    expect(parseLocationText(`${locationText(dhaka)} meet me here`)).toBeNull();
    expect(parseLocationText('\u{1F4CD} Location: https://maps.apple.com/?ll=95,10')).toBeNull();
    expect(parseLocationText(undefined)).toBeNull();
  });
  it('a live message keeps its content through the timeline mapper', () => {
    const text = locationText(dhaka, true, newShareKey());
    expect(mapApiMessageToTimeline({ messageType: 'location_live', content: text }).text).toBe(text);
  });
});

describe('position updates', () => {
  const key = newShareKey();
  it('are encrypted and bound to the share', () => {
    const ciphertext = sealPosition(dhaka, '7', key);
    expect(ciphertext).not.toContain('23.81');
    expect(openPosition({ shareId: '7', ciphertext }, key)).toMatchObject(dhaka);
    expect(openPosition({ shareId: '8', ciphertext }, key)).toBeNull();
    expect(openPosition({ shareId: '7', ciphertext }, newShareKey())).toBeNull();
  });
  it('plain coordinates are refused when there is a key', () => {
    expect(openPosition({ shareId: '7', lat: 1, lng: 2 }, key)).toBeNull();
    expect(openPosition({ shareId: '7', lat: 1, lng: 2 }, null)).toMatchObject({ lat: 1, lng: 2 });
  });
});

describe('throttling', () => {
  const last = { at: 0, pos: dhaka };
  const near = { lat: dhaka.lat + 0.0001, lng: dhaka.lng }; // about 11 m
  const far = { lat: dhaka.lat + 0.0005, lng: dhaka.lng }; // about 55 m
  it('measures distance', () => {
    expect(distanceMeters(dhaka, near)).toBeGreaterThan(10);
    expect(distanceMeters(dhaka, near)).toBeLessThan(13);
  });
  it('sends first, on movement after the gap, and as a heartbeat', () => {
    expect(shouldSendUpdate(null, dhaka, 0)).toBe(true);
    expect(shouldSendUpdate(last, far, MIN_SEND_GAP_MS - 1)).toBe(false);
    expect(shouldSendUpdate(last, far, MIN_SEND_GAP_MS)).toBe(true);
    expect(shouldSendUpdate(last, near, MIN_SEND_GAP_MS)).toBe(false);
    expect(shouldSendUpdate(last, near, HEARTBEAT_MS)).toBe(true);
  });
});

describe('expiry', () => {
  const base = { now: 1_000_000, expiresAt: 2_000_000, startedAt: 900_000, stopped: false, list: null };
  it('reads ISO and numeric times', () => {
    expect(parseTime('1970-01-01T00:00:01Z')).toBe(1000);
    expect(parseTime(5)).toBe(5);
    expect(parseTime('x')).toBeNull();
  });
  it('ends on time, on stop, or when the server no longer lists it', () => {
    expect(liveEnded(base)).toBe(false);
    expect(liveEnded({ ...base, now: 2_000_000 })).toBe(true);
    expect(liveEnded({ ...base, stopped: true })).toBe(true);
    expect(liveEnded({ ...base, list: { fetchedAt: 990_000, has: false } })).toBe(true);
    expect(liveEnded({ ...base, list: { fetchedAt: 901_000, has: false } })).toBe(false);
  });
});

describe('tiles', () => {
  it('cover the view around the point', () => {
    const tiles = tileLayout(dhaka, 16, 250, 140);
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.length).toBeLessThanOrEqual(6);
    expect(Math.min(...tiles.map(t => t.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map(t => t.left + 192))).toBeGreaterThanOrEqual(250);
    expect(Math.max(...tiles.map(t => t.top + 192))).toBeGreaterThanOrEqual(140);
  });
  it('knows the centre tile', () => {
    const [t] = tileLayout({ lat: 0, lng: 0 }, 1, 1, 1);
    expect(t.uri).toMatch(/\/1\/[01]\/[01]\.png$/);
  });
  it('wraps across the date line', () => {
    expect(tileLayout({ lat: 0, lng: 179.999 }, 4, 250, 140).every(t => !/\/16\//.test(t.uri))).toBe(true);
  });
});

describe('map WebView', () => {
  it('accepts only well-formed messages', () => {
    expect(parseMapMessage('{"type":"ready"}')).toEqual({ type: 'ready' });
    expect(parseMapMessage('{"type":"moved","lat":1,"lng":2,"x":3}')).toEqual({ type: 'moved', lat: 1, lng: 2 });
    expect(parseMapMessage('{"type":"place","index":3}')).toEqual({ type: 'place', index: 3 });
    for (const bad of ['{"type":"place","index":-1}', '{"type":"place","index":"1"}', 'x', 'null', '{"type":"open"}', '{"type":"moved","lat":"1","lng":2}', '{"type":"moved","lat":91,"lng":2}', '{"type":"moved","lat":1e999,"lng":2}', 5]) {
      expect(parseMapMessage(bad)).toBeNull();
    }
  });
  it('navigates nowhere and loads only the pinned files and tiles', () => {
    expect(isMapPage('about:blank')).toBe(true);
    expect(isMapPage('https://hopenity.com/')).toBe(true);
    expect(isMapPage('https://hopenity.com/login')).toBe(false);
    expect(isMapPage('https://unpkg.com/')).toBe(false);
    const html = mapHtml(dhaka, 'view', false);
    expect(html.match(/integrity="sha256-[^"]+" crossorigin="anonymous"/g)).toHaveLength(2);
    expect(html.match(/(?:src|href)="https:[^"]+"/g)).toEqual([
      'href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"',
      'src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"',
      'href="https://www.openstreetmap.org/copyright"',
    ]);
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("img-src https://tile.openstreetmap.org data:; connect-src 'none'");
    expect(html).toContain('© OpenStreetMap');
  });
});

describe('the person as the marker', () => {
  const photo = 'https://cdn.example.com/u/1.jpg?w=80&h=80';
  it('allows that one photo and nothing else from its host', () => {
    const html = mapHtml(dhaka, 'view', false, true, true, { name: 'Raihan', photo });
    expect(html).toContain("img-src https://tile.openstreetmap.org data: https://cdn.example.com/u/1.jpg; connect-src 'none'");
    expect(html).toContain('src="https://cdn.example.com/u/1.jpg?w=80&amp;h=80"');
    expect(html).toContain('<b>&#82;</b>');
  });
  it('falls back to the initial for an address that could break out of the page', () => {
    for (const bad of ['http://a.com/x.jpg', 'https://a.com/x.jpg"onload=', "https://a.com/x';alert(1)//", 'https://a.com/x; script-src *', 'https://a.com/<b>', 'file:///x', null, 5]) {
      expect(photoUrl(bad)).toBeNull();
    }
    expect(mapHtml(dhaka, 'view', false, true, false, { name: '<b>', photo: 'javascript:1' })).not.toContain('<img');
  });
});

describe('why a position request failed', () => {
  it('a refusal is blocked on iPhone and denied on Android', () => {
    expect(locateFailure(1, undefined, 'ios')).toBe('blocked');
    expect(locateFailure(1, undefined, 'android')).toBe('denied');
  });
  it('says "off" only when location services are off', () => {
    expect(locateFailure(2, 'No location provider available.', 'android')).toBe('off');
    expect(locateFailure(2, 'Location not available (FusedLocationProvider/settings).', 'android')).toBe('off');
    expect(locateFailure(2, 'Location services disabled.', 'ios')).toBe('off');
  });
  it('no fix yet and time-outs are not "off"', () => {
    expect(locateFailure(2, undefined, 'ios')).toBe('timeout');
    expect(locateFailure(2, 'Unable to retrieve location due to a network failure', 'ios')).toBe('timeout');
    expect(locateFailure(2, 'Location not available (FusedLocationProvider/lastLocation).', 'android')).toBe('timeout');
    expect(locateFailure(3, 'Location request timed out', 'android')).toBe('timeout');
    expect(locateFailure(undefined, undefined, 'ios')).toBe('timeout');
  });
});

describe('names, requests and suggestions', () => {
  it('a chosen place carries its name, in any script, and nothing else gets through', () => {
    for (const name of ['City Hospital & Clinic #2', 'ঢাকা মেডিকেল কলেজ']) {
      expect(parseLocationText(locationText(dhaka, false, null, name))).toEqual({ ...dhaka, live: false, key: null, name });
    }
    expect(parseLocationText(`${locationText(dhaka)}&q=%E0%A4%A`)).toEqual({ ...dhaka, live: false, key: null });
    expect(locationText(dhaka, true, null, 'Home')).not.toContain('q=');
  });
  it('lists never show coordinates or links', () => {
    expect(visibleText(locationText(dhaka))).toBe('📍 Location');
    expect(visibleText(locationText(dhaka, false, null, 'City Hospital'))).toBe('📍 City Hospital');
    expect(visibleText(locationText(dhaka, true, newShareKey()))).toBe('📍 Live location');
    expect(visibleText(LOCATION_REQUEST_TEXT)).toBe('📍 Location request');
    expect(visibleText('hello')).toBe('hello');
    expect(isLocationRequest(`${LOCATION_REQUEST_TEXT} now`)).toBe(false);
  });
  it('the server gets the area, not the position', () => {
    expect(areaOf({ lat: 23.78123, lng: 90.40123 })).toEqual({ lat: 23.78, lng: 90.4 });
  });
  it('places sent before come first, the most used first, only when close by', () => {
    clearSharedPlaces();
    rememberPlace(dhaka, 'Office', 1);
    rememberPlace({ lat: 23.8203, lng: 90.4125 }, 'Home', 2);
    rememberPlace({ lat: 23.82031, lng: 90.4125 }, 'Home', 3);
    rememberPlace({ lat: 24.9, lng: 91.87 }, 'Sylhet', 4);
    const before = placesBefore(dhaka);
    expect(before.map(p => p.name)).toEqual(['Home', 'Office']);
    const found = readServerPlaces({ source: 'device', places: [{ id: 'a', name: 'Same building', ...dhaka, type: 'school' }, { id: 'b', name: 'Hospital', lat: 23.815, lng: 90.4125, type: 'hospital' }, { id: 'c', name: 5 }] }, dhaka);
    expect(mergeSuggestions(before, found.places).map(p => p.name)).toEqual(['Home', 'Office', 'Hospital']);
    expect(sharedNearby(null).map(p => p.name)).toEqual(['Sylhet', 'Home', 'Office']);
    clearSharedPlaces();
    expect(placesBefore(dhaka)).toEqual([]);
  });
  it('without a position the map still has somewhere to open', () => {
    const at = (lat: number, lng: number) => ({ id: `${lat}`, name: 'Place', lat, lng, type: 'landmark' });
    expect(readServerPlaces({ source: 'account', places: [], center: { ...dhaka, radiusKm: 5 } }, null).center).toEqual({ ...dhaka, radiusKm: 5, exact: true });
    // A server that does not send the point yet: the middle of its places, wide enough for all of them.
    const mid = readServerPlaces({ source: 'ip', places: [at(23.7, 90.4), at(23.9, 90.4)] }, null).center!;
    expect(mid.lat).toBeCloseTo(23.8);
    expect(mid.exact).toBe(false);
    expect(mid.radiusKm).toBeGreaterThan(11);
    expect(readServerPlaces({ source: 'device', places: [at(23.7, 90.4)] }, dhaka).center).toBeUndefined();
    expect(zoomFor(300)).toBeLessThan(zoomFor(20));
    expect(zoomFor(20)).toBeLessThan(zoomFor(5));
  });
  it('remembers the last area until logout', () => {
    rememberArea({ ...dhaka, radiusKm: 2 });
    expect(lastArea()).toEqual({ ...dhaka, radiusKm: 2 });
    clearSharedPlaces();
    expect(lastArea()).toBeNull();
  });
  it('offers the six times and a custom one', () => {
    expect(LIVE_PLANS.map(p => p.id)).toEqual(['15m', '30m', '1h', '3h', '6h', '15h']);
    expect(customPlan(150)).toEqual({ id: '150m', ms: 9_000_000 });
  });
});

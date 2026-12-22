import {
  HEARTBEAT_MS, MIN_SEND_GAP_MS, distanceMeters, liveEnded, locationText, newShareKey, openPosition,
  locateFailure, parseLocationText, parseMapMessage, parseTime, sealPosition, shouldSendUpdate, tileLayout,
} from '../src/services/location/geo';
import { isMapPage, mapHtml } from '../src/services/location/mapHtml';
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
    for (const bad of ['x', 'null', '{"type":"open"}', '{"type":"moved","lat":"1","lng":2}', '{"type":"moved","lat":91,"lng":2}', '{"type":"moved","lat":1e999,"lng":2}', 5]) {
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
    expect(html).toContain('© OpenStreetMap contributors');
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

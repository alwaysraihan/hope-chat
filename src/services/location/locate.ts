/** Permission, one position fix and following the position, with every way it can fail named. */
import { Linking, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { PERMISSIONS, RESULTS, checkMultiple, requestMultiple, type Permission } from 'react-native-permissions';
import { locateFailure, type LatLng, type LocateFailure } from './geo';

export type { LocateFailure };
export type LocateResult = { ok: true; coords: LatLng } | { ok: false; reason: LocateFailure };

const toLatLng = (p: { coords: { latitude: number; longitude: number; accuracy?: number } }): LatLng => ({
  lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy,
});

/** Android 12 and newer can allow only the rough area. Satellites are then not allowed to answer. */
let precise = true;

/** An answer this quick means Android showed no dialog: it will not ask again, and only Settings can help. */
const NO_DIALOG_MS = 400;

/**
 * Android asks here. On iOS the first position request shows the system prompt by itself (the permissions library's
 * location handler is not compiled into this app), and a refusal comes back as an error from that request.
 */
async function androidPermission(ask: boolean): Promise<'granted' | 'denied' | 'blocked'> {
  const both = [PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION, PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION] as Permission[];
  const granted = (r: Record<string, string>) => {
    precise = r[both[0]!] === RESULTS.GRANTED;
    return both.some(p => r[p] === RESULTS.GRANTED);
  };
  if (granted(await checkMultiple(both))) return 'granted';
  if (!ask) return 'denied';
  const at = Date.now();
  const r = await requestMultiple(both);
  if (granted(r)) return 'granted';
  // "Blocked" is also the answer after a dialog that was merely closed, and there asking again works.
  return Date.now() - at < NO_DIALOG_MS && both.some(p => r[p] === RESULTS.BLOCKED) ? 'blocked' : 'denied';
}

/* ───────── Following the position ─────────
 * One native observer for everybody: the library gives two watchers the same id once an earlier one has ended. */

type Listener = { moved: (at: LatLng) => void; failed?: (reason: LocateFailure) => void };
const listeners = new Set<Listener>();
let observer: { id: number; exact: boolean } | null = null;
let last: LatLng | null = null;
let configured = false;

function observe(exact: boolean) {
  if (observer) Geolocation.clearWatch(observer.id);
  if (Platform.OS === 'android' && !configured) {
    configured = true;
    // By default the library waits for satellites, which takes long or fails indoors. Google's provider answers from
    // Wi-Fi and mobile networks at once; phones without it keep the default. This file asks for the permission itself.
    Geolocation.setRNConfiguration({ skipPermissionRequests: true, locationProvider: 'playServices' });
  }
  observer = {
    exact,
    id: Geolocation.watchPosition(
      p => { last = toLatLng(p); [...listeners].forEach(l => l.moved(last!)); },
      e => { const reason = locateFailure(e?.code, e?.message, Platform.OS); [...listeners].forEach(l => l.failed?.(reason)); },
      // A position up to a minute old comes at once; newer ones follow.
      { enableHighAccuracy: exact, distanceFilter: 10, maximumAge: 60_000 },
    ),
  };
}

/** Calls `moved` with the position now and whenever it changes. Needs the permission. Returns the way to stop. */
export function followPosition(moved: Listener['moved'], failed?: Listener['failed']): () => void {
  const l: Listener = { moved, failed };
  listeners.add(l);
  if (!observer || (precise && !observer.exact)) observe(precise);
  // Someone standing still sends no new position to a second listener.
  else if (last) { const at = last; setTimeout(() => { if (listeners.has(l)) moved(at); }, 0); }
  return () => {
    if (!listeners.delete(l) || listeners.size > 0 || !observer) return;
    Geolocation.clearWatch(observer.id);
    observer = null;
    last = null;
  };
}

const FIRST_FIX_MS = 15_000;
const ROUGH_AFTER_MS = 6_000;

/** The first position there is. The library's own one-time request breaks when two of them overlap, so this follows. */
function androidFix(): Promise<LocateResult> {
  return new Promise(resolve => {
    let stop = () => {};
    const done = (r: LocateResult) => { clearTimeout(rough); clearTimeout(end); stop(); resolve(r); };
    // Phones without Google's provider: network positioning works where satellites do not reach.
    const rough = setTimeout(() => { if (precise && listeners.size === 1) observe(false); }, ROUGH_AFTER_MS);
    const end = setTimeout(() => done({ ok: false, reason: 'timeout' }), FIRST_FIX_MS);
    // "Not available" is normal for a moment after the permission or the location switch: keep waiting.
    stop = followPosition(coords => done({ ok: true, coords }), reason => { if (reason === 'off') done({ ok: false, reason }); });
  });
}

const iosFix = (enableHighAccuracy: boolean) =>
  new Promise<LocateResult>(resolve => {
    Geolocation.getCurrentPosition(
      p => resolve({ ok: true, coords: toLatLng(p) }),
      e => resolve({ ok: false, reason: locateFailure(e?.code, e?.message, Platform.OS) }),
      { enableHighAccuracy, timeout: 20_000, maximumAge: 10_000 },
    );
  });

/** `ask` false: only look, never show Android's permission dialog (used when the app comes back to the front). */
export async function locate(ask = true): Promise<LocateResult> {
  try {
    if (Platform.OS === 'android') {
      const p = await androidPermission(ask);
      return p === 'granted' ? await androidFix() : { ok: false, reason: p };
    }
    const first = await iosFix(true);
    // Indoors GPS can time out where network positioning still works.
    return !first.ok && first.reason === 'timeout' ? await iosFix(false) : first;
  } catch {
    return { ok: false, reason: 'timeout' };
  }
}

export function openLocationSettings(reason: LocateFailure) {
  if (Platform.OS === 'android' && reason === 'off') {
    void Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() => Linking.openSettings());
  } else void Linking.openSettings();
}

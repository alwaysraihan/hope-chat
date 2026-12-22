/** Permission and one position fix, with every way it can fail named. */
import { Linking, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { PERMISSIONS, RESULTS, checkMultiple, requestMultiple, type Permission } from 'react-native-permissions';
import type { LatLng } from './geo';

export type LocateFailure = 'denied' | 'blocked' | 'off' | 'timeout';
export type LocateResult = { ok: true; coords: LatLng } | { ok: false; reason: LocateFailure };

export const toLatLng = (p: { coords: { latitude: number; longitude: number; accuracy?: number } }): LatLng => ({
  lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy,
});

/** Precise location granted on Android (always true on iOS, where the system decides). */
let precise = true;
export const isPrecise = () => precise;

/**
 * Android asks here. On iOS the first position request shows the system prompt by itself (the permissions library's
 * location handler is not compiled into this app), and a refusal comes back as an error from that request.
 */
async function androidPermission(): Promise<'granted' | 'denied' | 'blocked'> {
  const fine = PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION as Permission;
  const coarse = PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION as Permission;
  let r = await checkMultiple([fine, coarse]);
  if (r[fine] !== RESULTS.GRANTED && r[coarse] !== RESULTS.GRANTED) r = await requestMultiple([fine, coarse]);
  precise = r[fine] === RESULTS.GRANTED;
  if (precise || r[coarse] === RESULTS.GRANTED) return 'granted';
  return r[fine] === RESULTS.BLOCKED || r[coarse] === RESULTS.BLOCKED ? 'blocked' : 'denied';
}

const fix = (enableHighAccuracy: boolean, timeout: number) =>
  new Promise<LocateResult>(resolve => {
    Geolocation.getCurrentPosition(
      p => resolve({ ok: true, coords: toLatLng(p) }),
      // 1 = refused, 2 = no provider (location services off), 3 = timed out.
      e => resolve({ ok: false, reason: e?.code === 1 ? (Platform.OS === 'ios' ? 'blocked' : 'denied') : e?.code === 2 ? 'off' : 'timeout' }),
      { enableHighAccuracy, timeout, maximumAge: 10_000 },
    );
  });

export async function locate(): Promise<LocateResult> {
  try {
    if (Platform.OS === 'android') {
      const p = await androidPermission();
      if (p !== 'granted') return { ok: false, reason: p };
    }
    const first = await fix(precise, 20_000);
    // Indoors GPS can time out where network positioning still works.
    return !first.ok && first.reason === 'timeout' ? fix(false, 20_000) : first;
  } catch {
    return { ok: false, reason: 'timeout' };
  }
}

export function openLocationSettings(reason: LocateFailure) {
  if (Platform.OS === 'android' && reason === 'off') {
    void Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() => Linking.openSettings());
  } else void Linking.openSettings();
}

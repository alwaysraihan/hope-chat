/**
 * Decides whether the Chithi screens should skip their showpiece animations (envelope, unfolding, idle loops)
 * and just fade the letter in. True when the person asked for reduced motion, or the phone is an older Android
 * (API < 29, i.e. Android 9 and below), which is where these layered animations stutter. We cannot read the
 * phone's RAM from JS without a native module, so an unknown device is treated as capable.
 */
import { Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/** Android 9 and older. Anything else (iOS, newer Android) counts as capable. */
export const isLowEndDevice = (os: string = Platform.OS, version: string | number = Platform.Version): boolean =>
  os === 'android' && Number(version) < 29;

/** The short fade used instead of the envelope and the unfolding. */
export const LIGHT_FADE_MS = 220;

export function useLightMotion() {
  const reduceMotion = useReducedMotion();
  const lowEnd = isLowEndDevice();
  return { reduceMotion, lowEnd, light: reduceMotion || lowEnd };
}

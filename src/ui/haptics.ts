import { NativeModules, Platform, Vibration } from 'react-native';

type Kind = 'select' | 'light' | 'medium' | 'success';
const ANDROID_MS: Record<Kind, number> = { select: 8, light: 10, medium: 18, success: 24 };

/**
 * A short tap under the finger, for moments that change something: a menu opens, a reaction is picked, sharing starts.
 * Not for every button: constant buzzing is noise. Silent on an iPhone build without the native part.
 */
export function haptic(kind: Kind = 'light'): void {
  try {
    if (Platform.OS === 'android') Vibration.vibrate(ANDROID_MS[kind]);
    else NativeModules.HopeChatHaptics?.play?.(kind);
  } catch { /* never in the way of the action itself */ }
}

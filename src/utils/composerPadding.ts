import { Platform } from 'react-native';

/**
 * Space under the message box. On an iPhone the home bar's area is generous, so the box may sit 8 into it. Android's
 * gesture bar has only a thin strip (some phones report 16, some nothing at all), and the box lay right on the bar:
 * there it stays clear of the whole strip, with a gap of its own.
 */
export function composerBottomPadding(keyboardOpen: boolean, inset: number, os: string = Platform.OS): number {
  if (keyboardOpen) return 8;
  return os === 'android' ? Math.max(inset + 8, 24) : Math.max(inset - 8, 8);
}

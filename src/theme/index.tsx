import { Appearance } from 'react-native';

// ─── Base palettes ────────────────────────────────────────────────────────────
// Kept in sync with ThemeContext.ts lightColors / darkColors.

export const lightPalette = {
  primary: '#FF4E8C',
  primaryLight: '#FF7FA8',
  primaryDark: '#FF4E8C',
  background: '#F3F3F6', // prototype --b1: grouped pages (cards are b0)
  surface: '#F3F3F6',
  backgroundDeep: '#E9E9EE',
  darkBg: '#0E0F14',
  white: '#FFFFFF',
  border: '#E9E9EE',
  textPrimary: '#0E0F14',
  textSecondary: '#5D6170',
  placeholder: '#9A9EAB',
  accent: '#FF4E8C',
  success: '#1FB37A',
  error: '#FF3B4E',
  cardBg: '#FFFFFF',
  inputBg: '#F3F3F6',
  bubbleOut: '#FF4E8C', // 4.8:1 with white text (WCAG AA); brand #FF4E8C is 3.1:1
  bubbleIn: '#F3F3F6',
  bubbleTextOut: '#FFFFFF',
  bubbleTextIn: '#0E0F14',
  // HopeChat 2.0 kit tokens (prototype: --b2, --t3, --ln, --warn, --pt, glass)
  surface2: '#E9E9EE',
  textTertiary: '#9A9EAB',
  hairline: 'rgba(14,15,20,0.08)',
  warning: '#FF9F0A',
  primaryTint: 'rgba(255,78,140,0.11)',
  primaryStrong: '#FF4E8C',
  glass: 'rgba(255,255,255,0.86)',
  glassBorder: 'rgba(14,15,20,0.06)',
};

export const darkPalette = {
  primary: '#FF4E8C',
  primaryLight: '#FF7FA8',
  primaryDark: '#FF4E8C',
  background: '#16161C', // prototype dark --b1
  surface: '#16161C',
  backgroundDeep: '#000000',
  darkBg: '#000000',
  white: '#0B0B0F',
  border: '#202028',
  textPrimary: '#F4F4F6',
  textSecondary: '#A3A6B2',
  placeholder: '#6C7080',
  accent: '#FF4E8C',
  success: '#1FB37A',
  error: '#FF3B4E',
  cardBg: '#0B0B0F', // prototype dark --b0
  inputBg: '#16161C',
  bubbleOut: '#FF4E8C', // 4.8:1 with white text (WCAG AA); brand #FF4E8C is 3.1:1
  bubbleIn: '#202028',
  bubbleTextOut: '#FFFFFF',
  bubbleTextIn: '#F4F4F6',
  surface2: '#202028',
  textTertiary: '#6C7080',
  hairline: 'rgba(255,255,255,0.09)',
  warning: '#FF9F0A',
  primaryTint: 'rgba(255,78,140,0.16)',
  primaryStrong: '#FF4E8C',
  glass: 'rgba(22,22,28,0.88)',
  glassBorder: 'rgba(255,255,255,0.1)',
};

/**
 * `colorss` is a mutable object. ThemeContext mutates it via `applyThemePalette`
 * whenever the user toggles dark / light mode, so components that read it at
 * render time (inline styles, useMemo) always get the current palette.
 *
 * ⚠️  Module-level StyleSheet.create bakes values in at module-init time and
 * will NOT react to palette changes.  Wrap them in `themedStyles(() => StyleSheet.create({…}))`
 * or move them inside the component with useMemo(() => StyleSheet.create({…}), [colorss]).
 */
function resolveInitialPalette() {
  // Lazily read MMKV only when the module is first imported (avoids import-time
  // crashes on Android where MMKV may not be ready at cold-start).
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    const store = createMMKV({ id: 'hopechat-chat-prefs-v1' });
    if (store.contains('dark_mode_v1')) {
      return store.getBoolean('dark_mode_v1') ? darkPalette : lightPalette;
    }
  } catch { /* MMKV not ready — fall through */ }
  return Appearance.getColorScheme() === 'dark' ? darkPalette : lightPalette;
}

export const colorss = { ...resolveInitialPalette() };

/** Called by ThemeContext when the user switches themes at runtime. */
export function applyThemePalette(dark: boolean): void {
  const next = dark ? darkPalette : lightPalette;
  if (colorss.background === next.background) return;
  Object.assign(colorss, next);
  paletteVersion += 1;
}

let paletteVersion = 0;
/** Module-level styles that follow dark / light: rebuilt on first use after the theme changes. */
export function themedStyles<T extends object>(make: () => T): T {
  let built: T | null = null;
  let version = -1;
  return new Proxy({} as T, {
    get(_, key) {
      if (!built || version !== paletteVersion) {
        built = make();
        version = paletteVersion;
      }
      return (built as any)[key];
    },
  });
}

// ─── Misc exports (unchanged) ─────────────────────────────────────────────────

export const colors = {
  background: '#0F0F1A',
  backgroundCard: '#1e1e30',
  backgroundDeep: '#0d0d1a',
  surface: '#1a1a2c',
  border: '#1e1e30',
  purple: '#7C3AED',
  purpleLight: '#9B5CF6',
  purpleMuted: 'rgba(124,58,237,0.15)',
  purpleBorder: 'rgba(124,58,237,0.3)',
  white: '#FFFFFF',
  textPrimary: '#F0F0FF',
  textSecondary: '#8888aa',
  textMuted: '#5a5a7a',
  textUnread: '#c0c0d8',
  online: '#22c55e',
  pink: '#FF4E8C',
  amber: '#F59E0B',
};

export const fonts = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

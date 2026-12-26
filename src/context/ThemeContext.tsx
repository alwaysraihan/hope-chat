import type { ChatSkin } from '../services/v2/chatSkin';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Appearance, Platform } from 'react-native';
import {
  getDarkMode,
  isDarkModeExplicitlySet,
  setDarkMode,
} from '../services/chatPrefs';
import { applyThemePalette } from '../theme';

// ─── Color palettes ────────────────────────────────────────────────────────────
// Both palettes mirror the full shape of the static `colorss` export in
// src/theme/index.tsx so that components can shadow `colorss` with useColors()
// without any TypeScript errors.
// These are re-exported as the source-of-truth; `theme/index.tsx` derives from them.

export type AppColors = {
  // Primary brand
  primary: string;
  primaryLight: string;
  primaryDark: string;
  // Backgrounds
  background: string;
  surface: string;
  backgroundDeep: string;
  darkBg: string;
  // Neutral
  white: string;
  border: string;
  // Text
  textPrimary: string;
  textSecondary: string;
  placeholder: string;
  // Semantic
  accent: string;
  success: string;
  error: string;
  // Cards / inputs (used by settings/profile screens)
  cardBg: string;
  inputBg: string;
  // Chat bubbles
  bubbleOut: string;
  bubbleIn: string;
  bubbleTextOut: string;
  bubbleTextIn: string;
  // HopeChat 2.0 kit
  surface2: string;
  textTertiary: string;
  hairline: string;
  /** Switch track when off: must show on a card in both modes. */
  switchOff: string;
  warning: string;
  primaryTint: string;
  /** Brand pink behind white text (buttons, badges): #FF4E8C is only 3.1:1 with white, this is 4.8:1 (WCAG AA). */
  primaryStrong: string;
  glass: string;
  glassBorder: string;
};

export const lightColors: AppColors = {
  switchOff: '#D5D5DC',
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
  error: '#D3122B', // 5.4:1 on white (WCAG AA text); #FF3B4E was 3.5:1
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

export const darkColors: AppColors = {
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
  switchOff: '#3A3A44',
  warning: '#FF9F0A',
  primaryTint: 'rgba(255,78,140,0.16)',
  primaryStrong: '#FF4E8C',
  glass: 'rgba(22,22,28,0.88)',
  glassBorder: 'rgba(255,255,255,0.1)',
};

// ─── Context ───────────────────────────────────────────────────────────────────

type ThemeContextValue = {
  isDark: boolean;
  colors: AppColors;
  toggleDarkMode: () => void;
  /** Inside a chat with a wallpaper or theme: bars are see-through there. */
  overPicture?: boolean;
  /** Inside a chat with a theme: the colours of its header and message bar. */
  skin?: ChatSkin | null;
  /** Increments on every theme switch — use as key/dep to force re-computation of module-level StyleSheets. */
  themeVersion: number;
};

const ThemeContext = createContext<ThemeContextValue>({
  isDark: false,
  colors: lightColors,
  toggleDarkMode: () => {},
  themeVersion: 0,
});

/**
 * Determine the initial dark-mode state:
 * 1. If the user has explicitly toggled it before → respect their choice.
 * 2. Otherwise → follow the OS colour scheme (dark / light / null=light).
 */
function resolveInitialDark(): boolean {
  if (isDarkModeExplicitlySet()) {
    return getDarkMode();
  }
  return Appearance.getColorScheme() === 'dark';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState<boolean>(resolveInitialDark);
  const [themeVersion, setThemeVersion] = useState(0);

  // Keep the mutable colorss export in sync with current theme so that
  // components reading it at render time (inline styles, useMemo) stay correct.
  // Done while rendering (it is a no-op when nothing changed) so children never draw one frame behind.
  applyThemePalette(isDark);
  useEffect(() => {
    // iOS keyboards and system pickers follow the app's own light/dark choice, not
    // only the phone's. Left alone while the app is simply following the phone.
    if (Platform.OS === 'ios' && isDarkModeExplicitlySet()) Appearance.setColorScheme(isDark ? 'dark' : 'light');
  }, [isDark]);

  // Follow OS colour scheme changes when the user has NOT set an explicit pref.
  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      if (isDarkModeExplicitlySet()) return; // user has a saved preference — don't override
      setIsDark(colorScheme === 'dark');
      setThemeVersion(v => v + 1);
    });
    return () => sub.remove();
  }, []);

  const toggleDarkMode = useCallback(() => {
    setIsDark(prev => {
      const next = !prev;
      setDarkMode(next);
      applyThemePalette(next);
      setThemeVersion(v => v + 1);
      return next;
    });
  }, []);

  const colors = isDark ? darkColors : lightColors;

  return (
    <ThemeContext.Provider value={{ isDark, colors, toggleDarkMode, themeVersion }}>
      {children}
    </ThemeContext.Provider>
  );
}

/**
 * Colours for a chat with a wallpaper or theme: bubbles, times and the message box follow what is
 * behind them, not only the app's light or dark mode. `null` leaves the app's colours alone.
 */
export function chatPalette(app: AppColors, backdrop: { dark: boolean; bubbleOut: string | null } | null): AppColors {
  if (!backdrop) return app;
  const extra = backdrop.dark
    ? { surface: '#23232C', surface2: '#2C2C37', textSecondary: '#C9CBD6', textTertiary: '#A3A6B2', glass: 'rgba(18,18,24,0.72)' }
    : { surface: '#FFFFFF', surface2: '#FFFFFF', textSecondary: '#454957', textTertiary: '#5D6170', glass: 'rgba(255,255,255,0.78)' };
  const base = backdrop.dark ? darkColors : lightColors;
  return { ...base, ...extra, bubbleOut: backdrop.bubbleOut ?? base.bubbleOut };
}
export function ChatPaletteProvider({ colors, isDark, overPicture, skin = null, children }: { colors: AppColors; isDark: boolean; overPicture: boolean; skin?: ChatSkin | null; children: React.ReactNode }) {
  const parent = useContext(ThemeContext);
  const value = useMemo(() => ({ ...parent, colors, isDark, overPicture, skin }), [parent, colors, isDark, overPicture, skin]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

/**
 * Returns the current theme's full color palette in the same shape as the
 * static `colorss` from src/theme/index.tsx. Use inside components to shadow
 * the static import and get reactive dark-mode colors:
 *
 *   const colorss = useColors();
 */
export function useColors(): AppColors {
  return useContext(ThemeContext).colors;
}

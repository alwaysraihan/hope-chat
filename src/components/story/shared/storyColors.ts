import { useAppTheme } from '../../../context/ThemeContext';

/** Hopenity's DS pink (designTokens.ts). */
export const STORY_DS_PINK = '#FF4E8C';

/**
 * Hopenity's useSettingsColors (Ui/Molecules/DS/SettingsKit) for the story sheets, with its literal design-token
 * values (designTokens.ts dsColors), switched by HopeChat's own light / dark setting.
 */
export const useStorySheetColors = () => {
  const { isDark } = useAppTheme();
  const c = isDark
    ? { bg: '#0B0B0F', fill: '#16161C', fill2: '#202028', ink: '#F4F4F6', ink2: '#A3A6B2', ink3: '#6C7080', line: 'rgba(255,255,255,0.09)' }
    : { bg: '#FFFFFF', fill: '#F3F3F6', fill2: '#E9E9EE', ink: '#0E0F14', ink2: '#5D6170', ink3: '#9A9EAB', line: 'rgba(14,15,20,0.08)' };
  return {
    dark: isDark,
    page: isDark ? c.bg : c.fill,
    card: isDark ? c.fill : c.bg,
    fill: c.fill2,
    ink: c.ink,
    ink2: c.ink2,
    ink3: c.ink3,
    line: c.line,
    pink: STORY_DS_PINK,
  };
};

export type StorySheetColors = ReturnType<typeof useStorySheetColors>;

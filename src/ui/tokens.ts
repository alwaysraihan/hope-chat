/**
 * HopeChat 2.0 design tokens (from UIUX-Redesign/prototype/apps/hopechat.*).
 * Colors live in ThemeContext (useColors()); this file holds the rest.
 *
 * The prototype uses Plus Jakarta Sans for titles and Inter for body. Those
 * fonts are not bundled yet, so titles use the system font at weight 800 with
 * the prototype's tight letter-spacing. Swap `fonts.display` once bundled.
 */
import { TextStyle } from 'react-native';

export const fonts = {
  display: undefined as string | undefined,
  body: undefined as string | undefined,
};

export const radius = {
  sm: 10,
  md: 12, // search field, inputs
  lg: 16,
  xl: 18, // chips/cards in lists
  card: 22, // booking / grouped cards
  pill: 999,
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 };

export const type = {
  largeTitle: {
    fontFamily: fonts.display,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -1,
  } as TextStyle,
  title: { fontFamily: fonts.display, fontSize: 20, fontWeight: '800', letterSpacing: -0.5 } as TextStyle,
  headline: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 } as TextStyle,
  rowTitle: { fontSize: 16, fontWeight: '600' } as TextStyle,
  body: { fontSize: 15.5, lineHeight: 21 } as TextStyle,
  sub: { fontSize: 14, lineHeight: 19 } as TextStyle,
  caption: { fontSize: 12.5, lineHeight: 16 } as TextStyle,
  sectionLabel: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.3 } as TextStyle,
};

/** Online dot / success green used across avatars. */
export const ONLINE = '#1FB37A';
/** The only red on call screens (End). */
export const DANGER = '#FF3B4E';

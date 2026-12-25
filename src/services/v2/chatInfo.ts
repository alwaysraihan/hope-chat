/**
 * Adapter for HopeChat 2.0 chat-info / group screens. Screens import ONLY from here
 * for data the current backend cannot provide.
 */

/** Visual preview of each chat theme preset (ids match THEME_DATA in ThemeScreen). */
export type ThemePreview = {
  id: number;
  name: string;
  /** Gradient stops for the conversation background (single entry = flat). */
  bg: string[];
  /** Incoming bubble fill. */
  incoming: string;
  /** Outgoing bubble fill. */
  outgoing: string;
  outgoingText: string;
  incomingText: string;
};

// MOCK(backend): theme presets are client-defined today (ids 1-5 stored via saveChatTheme).
// A real catalogue (name + colours per id) would come from GET /v2/chat-themes.
export function getThemePreviews(): ThemePreview[] {
  return [
    { id: 1, name: 'Default', bg: ['#F4F4F7'], incoming: '#FFFFFF', outgoing: '#FF4E8C', outgoingText: '#FFFFFF', incomingText: '#14141A' },
    { id: 2, name: 'Night', bg: ['#15162B'], incoming: '#2A2A35', outgoing: '#B85C0A', outgoingText: '#FFFFFF', incomingText: '#F2F2F7' },
    { id: 3, name: 'Ocean', bg: ['#D9F0FF', '#C9E2FF'], incoming: '#FFFFFF', outgoing: '#0A84FF', outgoingText: '#FFFFFF', incomingText: '#14141A' },
    { id: 4, name: 'Mint', bg: ['#E6F6F2'], incoming: '#FFFFFF', outgoing: '#0F9D8A', outgoingText: '#FFFFFF', incomingText: '#14141A' },
    { id: 5, name: 'Sunset', bg: ['#FFE3C8', '#FFC6D9'], incoming: '#FFFFFFD9', outgoing: '#FF4E8C', outgoingText: '#FFFFFF', incomingText: '#14141A' },
  ];
}

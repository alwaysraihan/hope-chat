import { V2_MOCKS_ENABLED } from './mockFlag';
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
    { id: 2, name: 'Night', bg: ['#15151C'], incoming: '#2A2A35', outgoing: '#7C5CFF', outgoingText: '#FFFFFF', incomingText: '#F2F2F7' },
    { id: 3, name: 'Ocean', bg: ['#D9F0FF', '#C9E2FF'], incoming: '#FFFFFF', outgoing: '#0A84FF', outgoingText: '#FFFFFF', incomingText: '#14141A' },
    { id: 4, name: 'Mint', bg: ['#E6F6F2'], incoming: '#FFFFFF', outgoing: '#0F9D8A', outgoingText: '#FFFFFF', incomingText: '#14141A' },
    { id: 5, name: 'Sunset', bg: ['#FFE3C8', '#FFC6D9'], incoming: '#FFFFFFD9', outgoing: '#FF4E8C', outgoingText: '#FFFFFF', incomingText: '#14141A' },
  ];
}

/* ───────── Shared media / files / links ───────── */

export type SharedPhoto = { id: string; uri: string | null; month: string };
export type SharedFile = { id: string; name: string; type: string; sizeLabel: string; date: string };
export type SharedLink = { id: string; title: string; url: string; date: string };

// MOCK(backend): GET /v2/chats/:id/media?kind=photo|video&cursor= -> { items:[{id,url,thumbUrl,createdAt}] },
// grouped by month client-side. `uri: null` renders a neutral placeholder tile.
export function getSharedPhotos(_chatId?: string): SharedPhoto[] {
  if (!V2_MOCKS_ENABLED) return [];
  return Array.from({ length: 12 }).map((_, i) => ({ id: `p${i}`, uri: null, month: i < 9 ? 'December' : 'November' }));
}

// MOCK(backend): GET /v2/chats/:id/media?kind=file -> { items:[{id,name,mime,size,createdAt,url}] }
export function getSharedFiles(_chatId?: string): SharedFile[] {
  if (!V2_MOCKS_ENABLED) return [];
  return [
    { id: 'f1', name: 'Result sheet.pdf', type: 'PDF', sizeLabel: '1.2 MB', date: 'Dec 12' },
    { id: 'f2', name: 'Trip budget.xlsx', type: 'XLSX', sizeLabel: '86 KB', date: 'Dec 3' },
  ];
}

// MOCK(backend): GET /v2/chats/:id/media?kind=link -> { items:[{id,url,title,createdAt}] } (title from link preview)
export function getSharedLinks(_chatId?: string): SharedLink[] {
  if (!V2_MOCKS_ENABLED) return [];
  return [
    { id: 'l1', title: 'Picnic spots near Dhaka', url: 'https://example.com/picnic', date: 'Dec 10' },
  ];
}

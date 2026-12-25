const mem: Record<string, Map<string, unknown>> = {};
jest.mock('react-native-mmkv', () => ({
  createMMKV: ({ id }: { id: string }) => {
    const m = (mem[id] ??= new Map());
    return { getString: (k: string) => m.get(k), set: (k: string, v: unknown) => m.set(k, v), contains: (k: string) => m.has(k), getBoolean: (k: string) => m.get(k), getNumber: (k: string) => m.get(k), remove: (k: string) => m.delete(k) };
  },
}));
jest.mock('react-native-fs', () => ({ __esModule: true, default: { DocumentDirectoryPath: '/docs', mkdir: jest.fn(async () => undefined), copyFile: jest.fn(async () => undefined), unlink: jest.fn(async () => undefined) } }));

import { NIGHT_DIM, PLAIN_URI, WALLPAPERS, builtInUri, keepPhoto, resolveBackdrop, wallpaperById, wallpaperSource } from '../src/services/v2/wallpapers';
import { DEFAULT_WALLPAPER, THEME_ORDER, getThemeGallery } from '../src/services/v2/expression';

const base = { isDark: false, conv: {}, convWp: DEFAULT_WALLPAPER, global: { themePresetId: 1, wallpaperUri: null }, globalWp: DEFAULT_WALLPAPER, themes: getThemeGallery() };

describe('chat wallpapers', () => {
  it('every theme and night version points at a real wallpaper, and ids are unique', () => {
    expect(new Set(WALLPAPERS.map(w => w.id)).size).toBe(WALLPAPERS.length);
    expect(new Set(getThemeGallery().map(t => t.id)).size).toBe(getThemeGallery().length);
    for (const t of getThemeGallery()) if (t.id !== 1) expect(wallpaperById(t.wallpaper)).not.toBeNull();
    for (const w of WALLPAPERS) if (w.night) expect(wallpaperById(w.night)?.dark).toBe(true);
  });
  it('white text stays readable on every theme bubble except the brand pink', () => {
    const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    for (const t of getThemeGallery()) if ((t.id > 5 || t.id === 2) && t.outgoing !== '#FF4E8C') expect(1.05 / (lum(t.outgoing) + 0.05)).toBeGreaterThan(4.5);
  });
  it('themes come in the chosen order, each placed once, with the default first', () => {
    expect(getThemeGallery().map(t => t.id)).toEqual(THEME_ORDER);
    expect(THEME_ORDER[0]).toBe(1);
  });
  it('plain chat has no backdrop', () => expect(resolveBackdrop(base)).toBeNull());
  it('choosing Default gives a plain chat even under a theme', () => expect(resolveBackdrop({ ...base, conv: { wallpaperUri: PLAIN_URI, themePresetId: 9 } })).toBeNull());
  it("a chat's wallpaper beats its theme, and the theme still colours the bubbles", () => {
    const b = resolveBackdrop({ ...base, conv: { wallpaperUri: builtInUri('padma'), themePresetId: 8 } })!;
    expect(b.source).toBe(wallpaperById('padma')!.source);
    expect(b.bubbleOut).toBe('#0F766E');
  });
  it('a chosen colour beats the theme picture', () => {
    const b = resolveBackdrop({ ...base, conv: { themePresetId: 3 }, convWp: { ...DEFAULT_WALLPAPER, color: '#12121A' } })!;
    expect([b.source, b.color, b.dark]).toEqual([null, '#12121A', true]);
  });
  it('uses the all-chats theme only when the chat has none', () => {
    const global = { themePresetId: 3, wallpaperUri: null };
    expect(resolveBackdrop({ ...base, global })!.bubbleOut).toBe('#0A84FF');
    expect(resolveBackdrop({ ...base, global, conv: { themePresetId: 1 } })).toBeNull();
    expect(resolveBackdrop({ ...base, global, remotePreset: 4 })!.bubbleOut).toBe('#0F9D8A');
  });
  it('dark mode swaps in the night version, or dims a light picture', () => {
    const night = resolveBackdrop({ ...base, isDark: true, conv: { wallpaperUri: builtInUri('hoppi') }, convWp: { color: null, blur: 0, dim: 0, darkDim: 0 } })!;
    expect([night.source, night.dim, night.dark]).toEqual([wallpaperById('hoppi-night')!.source, 0, true]);
    expect(resolveBackdrop({ ...base, isDark: true, conv: { themePresetId: 3 } })!.dim).toBe(NIGHT_DIM);
  });
  it('an unknown built-in wallpaper falls back to plain', () => {
    expect(wallpaperSource('hcwall:from-the-future')).toBeNull();
    expect(resolveBackdrop({ ...base, conv: { wallpaperUri: 'hcwall:from-the-future' } })).toBeNull();
  });
  it('keeps its own copy of a gallery photo, by file name only', async () => {
    const saved = await keepPhoto('file:///tmp/x.jpg');
    expect(saved).toMatch(/^hcfile:wp_\d+\.jpg$/);
    expect(wallpaperSource(saved)).toEqual({ uri: `file:///docs/wallpapers/${saved.slice(7)}` });
    expect(await keepPhoto('https://a.b/c.jpg')).toBe('https://a.b/c.jpg');
  });
});

const mem: Record<string, Map<string, unknown>> = {};
jest.mock('react-native-mmkv', () => ({
  createMMKV: ({ id }: { id: string }) => {
    const m = (mem[id] ??= new Map());
    return { getString: (k: string) => m.get(k), set: (k: string, v: unknown) => m.set(k, v), contains: (k: string) => m.has(k), getBoolean: (k: string) => m.get(k), getNumber: (k: string) => m.get(k), remove: (k: string) => m.delete(k) };
  },
}));
const mockUnlink = jest.fn(async (_p: string) => undefined);
jest.mock('react-native-fs', () => ({ __esModule: true, default: { DocumentDirectoryPath: '/docs', unlink: (p: string) => mockUnlink(p) } }));

import { applyRemoteLook, decodeLook, encodeLook, readLook, writeLook } from '../src/services/chatLook';
import { getConvAppearance, setConvAppearance } from '../src/services/chatPrefs';
import { DEFAULT_WALLPAPER, getWallpaperSettings } from '../src/services/v2/expression';

const plain = { ...DEFAULT_WALLPAPER };
const hoppi = { themeId: 3, wallpaperUri: 'hcwall:hoppi', settings: { color: null, blur: 2, dim: 5, darkDim: 70 } };

describe('shared chat look', () => {
  it('a theme alone stays a plain number, which older apps read', () => {
    expect(encodeLook({ themeId: 3, wallpaperUri: null, settings: plain })).toBe('3');
    expect(decodeLook('3')).toEqual({ themeId: 3, wallpaperUri: null, settings: plain });
  });
  it('carries a design or a colour there and back, within the server limit', () => {
    expect(decodeLook(encodeLook(hoppi))).toEqual(hoppi);
    const colour = { themeId: 1, wallpaperUri: null, settings: { color: '#FFE3C8', blur: 0, dim: 0, darkDim: 70 } };
    expect(decodeLook(encodeLook(colour))).toEqual(colour);
    expect(encodeLook(hoppi).length).toBeLessThan(200);
  });
  it('never shares a photo or a link', () => {
    for (const uri of ['hcfile:wp_1.jpg', 'https://a.b/c.jpg', 'file:///x.jpg']) expect(encodeLook({ ...hoppi, wallpaperUri: uri })).toBe('3');
  });
  it('ignores values that are not a look', () => {
    for (const v of [null, '', 'dark', '0', '-1', '2.5', '|w=hoppi']) expect(decodeLook(v)).toBeNull();
    expect(decodeLook('3|w=../../etc|c=red')).toEqual({ themeId: 3, wallpaperUri: null, settings: plain });
  });
  it("shows the other person's change, and only touches this chat", () => {
    expect(applyRemoteLook('a', encodeLook(hoppi))).toBe(true);
    expect(getConvAppearance('a')).toMatchObject({ themePresetId: 3, wallpaperUri: 'hcwall:hoppi' });
    expect(getWallpaperSettings('a').darkDim).toBe(70);
    expect(getConvAppearance('b')).toEqual({});
    expect(applyRemoteLook('a', '5')).toBe(true);
    expect(getConvAppearance('a')).toMatchObject({ themePresetId: 5, wallpaperUri: null });
  });
  it('keeps your own photo when the chat opens again, and replaces it on a newer change', () => {
    setConvAppearance('c', { themePresetId: 2, wallpaperUri: 'hcfile:wp_9.jpg' });
    applyRemoteLook('c', '4');
    expect(getConvAppearance('c')).toMatchObject({ themePresetId: 4, wallpaperUri: 'hcfile:wp_9.jpg' });
    expect(applyRemoteLook('c', '4')).toBe(false);
    expect(mockUnlink).not.toHaveBeenCalled();
    applyRemoteLook('c', '6');
    expect(getConvAppearance('c').wallpaperUri).toBeNull();
    expect(mockUnlink).toHaveBeenCalledWith('/docs/wallpapers/wp_9.jpg');
  });
  it('undo puts everything back', () => {
    applyRemoteLook('d', encodeLook(hoppi));
    const before = readLook('d', 3);
    writeLook('d', { themeId: 8, wallpaperUri: null, settings: plain, shared: '8' });
    writeLook('d', before);
    expect(readLook('d', 3)).toEqual(before);
  });
});

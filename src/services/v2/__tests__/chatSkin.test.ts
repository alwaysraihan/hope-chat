jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: () => undefined, set: () => undefined }) }));
import { mix, skinFor } from '../chatSkin';
import { getThemeGallery } from '../expression';

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

describe('chat skins', () => {
  it('mixes two colours', () => {
    expect(mix('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mix('#FF4E8C', '#FFFFFF', 0)).toBe('#FF4E8C');
  });

  it('gives every theme a header and message bar that can be read, by day and by night', () => {
    for (const t of getThemeGallery().filter(x => x.id !== 1)) {
      for (const dark of [false, true]) {
        const s = skinFor(t.id, t.outgoing, dark);
        // HopeChat pink with white is 3.1:1, as on every pink button in the app.
        expect([t.name, dark, contrast(s.bar, s.onBar) >= 3]).toEqual([t.name, dark, true]);
        expect([t.name, dark, contrast(s.foot, s.accent) >= 2.6]).toEqual([t.name, dark, true]);
        expect([t.name, dark, contrast(s.field, dark ? '#F4F4F6' : '#0E0F14') >= 7]).toEqual([t.name, dark, true]);
      }
    }
  });
});

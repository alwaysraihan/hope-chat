jest.mock('react-native', () => ({ NativeModules: {} }));
jest.mock('react-native-fs', () => ({ __esModule: true, default: {} }));
import { stripLocationFrom } from '../stripLocation';

const txt = (s: string) => [...s].map(c => c.charCodeAt(0));
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (type: string, body: number[]) => [...u32(body.length + 8), ...txt(type), ...body];
async function strip(bytes: number[]) {
  const f = Uint8Array.from(bytes);
  await stripLocationFrom({
    size: f.length,
    read: async (at, n) => f.slice(at, at + n),
    write: async (at, b) => f.set(b, at),
  });
  return f;
}
const has = (f: Uint8Array, s: string) => String.fromCharCode(...f).includes(s);

it('photo: GPS and XMP go, the rotation tag and the picture stay', async () => {
  const entry = (tag: number, type: number, count: number, value: number[]) => [tag >> 8, tag & 255, 0, type, ...u32(count), ...value];
  const tiff = [
    ...txt('MM'), 0, 42, ...u32(8),
    0, 2, ...entry(0x0112, 3, 1, [0, 6, 0, 0]), ...entry(0x8825, 4, 1, u32(38)), ...u32(0), // directory, 8..38
    0, 1, ...entry(2, 5, 3, u32(56)), ...u32(0), // GPS directory, 38..56
    ...txt('LATITUDE-SECRET-24-BYTES'),
  ];
  const seg = (body: number[]) => [0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const f = await strip([
    0xff, 0xd8, ...seg([...txt('Exif\0\0'), ...tiff]), ...seg(txt('http://ns.adobe.com/xap/1.0/\0<gps>23.78</gps>')),
    0xff, 0xda, 0, 2, ...txt('PICTURE'),
  ]);
  expect(has(f, 'LATITUDE')).toBe(false);
  expect(has(f, '23.78')).toBe(false);
  expect(has(f, 'PICTURE')).toBe(true);
  expect(has(f, '\x01\x12\0\x03\0\0\0\x01\0\x06')).toBe(true);
});
it('video: the position boxes go, sizes and the video stay', async () => {
  const before = [
    ...box('ftyp', txt('isomisom')),
    ...box('moov', [...box('mvhd', txt('HEADER')), ...box('trak', box('udta', txt('+23.78+090.41/'))), ...box('udta', box('\u00a9xyz', txt('+23.78+090.41/'))), ...box('meta', txt('location +23.78'))]),
    ...box('mdat', txt('FRAMES udta')),
  ];
  const f = await strip(before);
  expect(f.length).toBe(before.length);
  expect(has(f, '23.78')).toBe(false);
  expect(has(f, 'HEADER')).toBe(true);
  expect(has(f, 'FRAMES udta')).toBe(true);
});
it('other and broken files are left alone', async () => {
  for (const b of [txt('GIF89a-and-more-bytes'), [0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9], [...u32(8), ...txt('ftypisom'), ...u32(999), ...txt('moov')]])
    expect([...(await strip(b))]).toEqual(b);
});

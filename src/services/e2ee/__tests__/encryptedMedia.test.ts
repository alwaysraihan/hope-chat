const mockFiles = new Map<string, string>();
const mockDownload = jest.fn();
jest.mock('react-native', () => ({
  NativeModules: {
    HopeChatSecure: {
      encryptFile: async (from: string, to: string, key: string) => void mockFiles.set(to, `enc(${key})${mockFiles.get(from)}`),
      decryptFile: async (from: string, to: string, key: string) => {
        const raw = mockFiles.get(from)!;
        if (!raw.startsWith(`enc(${key})`)) throw new Error('file_crypto');
        mockFiles.set(to, raw.slice(`enc(${key})`.length));
      },
    },
  },
}));
jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    CachesDirectoryPath: '/cache',
    mkdir: async () => undefined,
    exists: async (p: string) => mockFiles.has(p),
    stat: async (p: string) => ({ size: mockFiles.get(p)!.length }),
    copyFile: async (a: string, b: string) => void mockFiles.set(b, mockFiles.get(a)!),
    moveFile: async (a: string, b: string) => { mockFiles.set(b, mockFiles.get(a)!); mockFiles.delete(a); },
    unlink: async (p: string) => { if (!mockFiles.delete(p)) throw new Error('missing'); },
    downloadFile: (o: { fromUrl: string; toFile: string }) => ({ promise: mockDownload(o) }),
  },
}));
jest.mock('../../media/stripLocation', () => ({ stripLocation: async () => undefined }));
jest.mock('../identity', () => jest.requireActual('../identity'));
jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: () => undefined, set: () => undefined }) }));

import { openEncryptedMedia, parseEncryptedMedia, sealFile } from '../encryptedMedia';
import { buildDocumentWire, isTrustedDocumentUrl, parseDocumentWire } from '../../v2/documentWire';

beforeEach(() => { mockFiles.clear(); mockDownload.mockReset(); });

async function send(ext = 'jpg') {
  mockFiles.set(`/photo.${ext}`, 'hello');
  const f = await sealFile(`file:///photo.${ext}`, ext);
  const uploaded = mockFiles.get(f.path)!;
  return { uploaded, link: await f.finish('https://cdn.hopenity.com/files/enc/a.bin') };
}

it('uploads only encrypted bytes, and the link carries the key after the #', async () => {
  const { uploaded, link } = await send();
  expect(uploaded).toMatch(/^enc\(/);
  expect(parseEncryptedMedia(link)).toMatchObject({ url: 'https://cdn.hopenity.com/files/enc/a.bin', size: 5, ext: 'jpg' });
  // Everything that tells a photo by its link still does.
  expect(link).toMatch(/^https?:\/\/.+\.(jpg|jpeg|png|webp|gif)(\?|$)/i);
});
it('never downloads what this phone just sent, and leaves no other copies', async () => {
  const { link } = await send();
  const path = await openEncryptedMedia(link);
  expect(mockFiles.get(path)).toBe('hello');
  expect(mockDownload).not.toHaveBeenCalled();
  expect([...mockFiles.keys()].sort()).toEqual([path, '/photo.jpg'].sort());
});
it('downloads once for many viewers and asks the server for nothing but the file', async () => {
  const { uploaded, link } = await send();
  for (const k of [...mockFiles.keys()]) mockFiles.delete(k);
  mockDownload.mockImplementation(async o => { mockFiles.set(o.toFile, uploaded); return { statusCode: 200 }; });
  const [a, b] = await Promise.all([openEncryptedMedia(link), openEncryptedMedia(link)]);
  expect(a).toBe(b);
  expect(mockFiles.get(a)).toBe('hello');
  expect(mockDownload).toHaveBeenCalledTimes(1);
  expect(mockDownload.mock.calls[0][0].fromUrl).toBe('https://cdn.hopenity.com/files/enc/a.bin');
});
it('a changed file is refused and leaves nothing behind', async () => {
  const { link } = await send();
  mockFiles.clear();
  mockDownload.mockImplementation(async o => { mockFiles.set(o.toFile, 'enc(other)x'); return { statusCode: 200 }; });
  await expect(openEncryptedMedia(link)).rejects.toThrow();
  expect(mockFiles.size).toBe(0);
});
it('documents keep their name and key inside the message', async () => {
  const { link } = await send('pdf');
  const doc = parseDocumentWire(buildDocumentWire(link, 'My Bill.pdf', 5))!;
  expect(doc).toMatchObject({ name: 'My Bill.pdf', size: 5 });
  expect(parseEncryptedMedia(doc.url)!.key).toBe(parseEncryptedMedia(link)!.key);
  expect(isTrustedDocumentUrl(doc.url)).toBe(true);
  expect(isTrustedDocumentUrl(doc.url.replace('cdn.hopenity.com', 'evil.com'))).toBe(false);
});

it('makes a full link when the server answers with only the path', () => {
  const { buildEncryptedMedia: build, parseEncryptedMedia: parse } = require('../mediaLink');
  const key = 'A'.repeat(43);
  const link = build({ url: 'files/enc/x.bin', key, size: 5, ext: 'jpg' });
  expect(link).toBe(`https://cdn.hopenity.com/files/enc/x.bin#hce=${key}.5.jpg`);
  expect(parse(link)?.ext).toBe('jpg');
  expect(parse(build({ url: 'cdn1:files/a.bin', key, size: 1, ext: 'pdf' }))?.url).toBe('https://hopenity.nikolacdn.com/files/a.bin');
});

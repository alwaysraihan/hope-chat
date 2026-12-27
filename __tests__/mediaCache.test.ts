type Job = { url: string; ok: (r: { statusCode: number }) => void };
const mockJobs: Job[] = [];
const mockStopped = jest.fn();
const mockDisk = new Map<string, { mtime: Date; size: number }>();
jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    CachesDirectoryPath: '/cache',
    mkdir: async () => undefined,
    readDir: async () => [...mockDisk].map(([path, f]) => ({ path, name: path.split('/').pop(), ...f })),
    unlink: async (p: string) => { for (const k of [...mockDisk.keys()]) if (k === p || k.startsWith(`${p}/`)) mockDisk.delete(k); },
    moveFile: async (_a: string, b: string) => { mockDisk.set(b, { mtime: new Date(), size: 1 }); },
    // Like iPhone: stopping never settles the download's own promise.
    stopDownload: (id: number) => mockStopped(id),
    downloadFile: (o: { fromUrl: string }) => ({
      jobId: mockJobs.length,
      promise: new Promise(ok => { mockJobs.push({ url: o.fromUrl, ok }); }),
    }),
  },
}));
import { cachedMedia, clearMediaCache, dropMedia, keepMedia, mediaFileName } from '../src/services/media/mediaCache';

const url = (n: number) => `https://cdn.test/s${n}.mp4`;
const settle = () => new Promise<void>(done => { setTimeout(done, 5); });
beforeEach(async () => { await clearMediaCache(); await settle(); mockJobs.length = 0; mockStopped.mockClear(); mockDisk.clear(); });

test('keeps videos one at a time and then plays the copy', async () => {
  keepMedia([url(1), url(2)]);
  await settle();
  expect(mockJobs.map(j => j.url)).toEqual([url(1)]);
  mockJobs[0].ok({ statusCode: 200 });
  await settle();
  expect(cachedMedia(url(1))).toBe(`file:///cache/hcstory/${mediaFileName(url(1))}`);
  expect(cachedMedia(url(2))).toBe(url(2));
  expect(mockJobs[1].url).toBe(url(2));
});

test('a download no longer wanted stops, and the next one still starts', async () => {
  keepMedia([url(1)]);
  await settle();
  keepMedia([url(3)]);
  await settle();
  expect(mockStopped).toHaveBeenCalledWith(0);
  expect(mockJobs.map(j => j.url)).toEqual([url(1), url(3)]);
});

test('an error page is not kept, and a broken copy is forgotten', async () => {
  keepMedia([url(1), url(2)]);
  await settle();
  mockJobs[0].ok({ statusCode: 404 });
  await settle();
  expect(cachedMedia(url(1))).toBe(url(1));
  mockJobs[1].ok({ statusCode: 200 });
  await settle();
  dropMedia(url(2));
  expect(cachedMedia(url(2))).toBe(url(2));
});

test('old and unfinished files go when the app starts', async () => {
  mockDisk.set('/cache/hcstory/old.mp4', { mtime: new Date(Date.now() - 3 * 86400_000), size: 1 });
  mockDisk.set('/cache/hcstory/half.mp4.part', { mtime: new Date(), size: 1 });
  mockDisk.set('/cache/hcstory/new.mp4', { mtime: new Date(), size: 1 });
  keepMedia([]);
  await settle();
  expect([...mockDisk.keys()]).toEqual(['/cache/hcstory/new.mp4']);
});

test('streams and unknown types are left alone', () => {
  expect(mediaFileName('https://cdn.test/live.m3u8')).toBeNull();
  expect(mediaFileName('https://cdn.test/video')).toBeNull();
  expect(mediaFileName('https://cdn.test/a.mp4?x=1')).toMatch(/\.mp4$/);
});

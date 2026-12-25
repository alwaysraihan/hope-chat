/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('../../../config/env', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../../../redux/store', () => ({ store: { getState: () => ({ auth: { token: 'tok' } }) } }));
let mocks = false;
jest.mock('../mockFlag', () => ({ get V2_MOCKS_ENABLED() { return mocks; } }));
jest.mock('react-native-mmkv', () => {
  const m = new Map<string, string>();
  return { createMMKV: () => ({ getString: (k: string) => m.get(k), set: (k: string, v: string) => { m.set(k, v); } }) };
});
const fetchMock = jest.fn();
(globalThis as any).fetch = fetchMock;
const reply = (status: number, responseObject: any = null) => fetchMock.mockResolvedValueOnce({
  ok: status >= 200 && status < 300, status, json: async () => ({ responseObject, message: 'm' }),
});
const lastUrl = () => fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0] as string;
const lastInit = () => fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1] as any;
beforeEach(() => { fetchMock.mockReset(); mocks = false; });

import { fetchGifs, getInstalledPackIds, getStickerPacks, mapGif, mapStickerPack, prefsFromServer, prefsToServer, refreshStickers, DEFAULT_EXPRESSION_PREFS, setPackInstalled } from '../expression';

it('maps a sticker pack, skipping stickers with no text glyph', () => {
  expect(mapStickerPack({ id: 3, name: 'Eid', stickers: [{ text: '🌙' }, { url: 'x' }, '🕌'], manifest: { size: 1_800_000, format: 'lottie' }, category: 'Festive' }))
    .toMatchObject({ id: '3', name: 'Eid', emoji: '🌙', stickers: ['🌙', '🕌'], sizeMb: 1.8, animated: true, category: 'Festive' });
  expect(mapStickerPack({ id: 4, stickers: [{ url: 'x' }] })).toBeNull();
});
it('store and installed ids come from the server', async () => {
  // The app's own packs are there from the first moment, added, and never sent to the server.
  expect(getStickerPacks().map(p => p.id)).toEqual(['hope', 'kotha']);
  expect(getInstalledPackIds()).toEqual(['hope', 'kotha']);
  reply(200, [{ id: 1, name: 'A', stickers: ['😀'] }]);
  reply(200, { packIds: [1] });
  expect(await refreshStickers()).toBe(true);
  expect(getStickerPacks()).toHaveLength(3);
  expect(getInstalledPackIds()).toEqual(['hope', 'kotha', '1']);
  reply(200, {});
  expect(setPackInstalled('2', true)).toEqual(['hope', 'kotha', '1', '2']);
  expect(lastUrl()).toBe('https://api.test/api/v2/me/sticker-packs');
});
it('GIF search goes through the proxy; a missing proxy is reported, not faked', async () => {
  expect(mapGif({ id: 1, previewUrl: 'http://g/1.gif', title: 'Hi' })).toMatchObject({ id: '1', url: 'http://g/1.gif' });
  expect(mapGif({ id: 2 })).toBeNull();
  reply(200, [{ id: 1, url: 'http://g/1.gif' }]);
  expect((await fetchGifs('eid')).items).toHaveLength(1);
  expect(lastUrl()).toBe('https://api.test/api/v2/gifs/search?q=eid');
  // The next page: the server's cursor goes back as it came, and the last page has none.
  reply(200, { items: [{ id: 2, url: 'http://g/2.gif' }], nextCursor: '48' });
  expect((await fetchGifs('eid', '24')).next).toBe('48');
  expect(lastUrl()).toBe('https://api.test/api/v2/gifs/search?q=eid&cursor=24');
  reply(200, { items: [], nextCursor: null });
  expect((await fetchGifs('', '24')).next).toBeUndefined();
  expect(lastUrl()).toBe('https://api.test/api/v2/gifs/trending?cursor=24');
  reply(404); expect(await fetchGifs('')).toEqual({ available: false, items: [] });
  expect(lastUrl()).toBe('https://api.test/api/v2/gifs/trending');
});
it('prefs round trip with the server shape', () => {
  const body = prefsToServer({ ...DEFAULT_EXPRESSION_PREFS, wordEffectsOff: ['love'] }) as any;
  expect(body.wordEffects.love).toBe(false);
  expect(body.wordEffects.eid).toBe(true);
  expect(prefsFromServer({ bigEmoji: false, gifWifiOnly: 'x', wordEffects: { love: true, eid: false } })).toEqual({ bigEmoji: false, wordEffectsOff: ['eid'] });
});

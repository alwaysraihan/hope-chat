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
  expect(getStickerPacks()).toEqual([]);
  reply(200, [{ id: 1, name: 'A', stickers: ['😀'] }]);
  reply(200, { packIds: [1] });
  expect(await refreshStickers()).toBe(true);
  expect(getStickerPacks()).toHaveLength(1);
  expect(getInstalledPackIds()).toEqual(['1']);
  reply(200, {});
  setPackInstalled('2', true);
  expect(lastUrl()).toBe('https://api.test/api/v2/me/sticker-packs');
});
it('GIF search goes through the proxy; a missing proxy is reported, not faked', async () => {
  expect(mapGif({ id: 1, previewUrl: 'http://g/1.gif', title: 'Hi' })).toMatchObject({ id: '1', url: 'http://g/1.gif' });
  expect(mapGif({ id: 2 })).toBeNull();
  reply(200, [{ id: 1, url: 'http://g/1.gif' }]);
  expect((await fetchGifs('eid')).items).toHaveLength(1);
  expect(lastUrl()).toBe('https://api.test/api/v2/gifs/search?q=eid');
  reply(404); expect(await fetchGifs('')).toEqual({ available: false, items: [] });
  expect(lastUrl()).toBe('https://api.test/api/v2/gifs/trending');
});
it('prefs round trip with the server shape', () => {
  const body = prefsToServer({ ...DEFAULT_EXPRESSION_PREFS, wordEffectsOff: ['love'] }) as any;
  expect(body.wordEffects.love).toBe(false);
  expect(body.wordEffects.eid).toBe(true);
  expect(prefsFromServer({ bigEmoji: false, gifWifiOnly: 'x', wordEffects: { love: true, eid: false } })).toEqual({ bigEmoji: false, wordEffectsOff: ['eid'] });
});

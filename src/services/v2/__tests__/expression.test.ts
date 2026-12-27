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

import { fetchGifs, loadGifs, savedGifs, getInstalledPackIds, getStickerPacks, mapGif, mapStickerPack, prefsFromServer, prefsToServer, refreshStickers, DEFAULT_EXPRESSION_PREFS, setPackInstalled } from '../expression';

const pic = { url: 'https://cdn.hopenity.com/stickers/1/a.png' };
it('maps a sticker pack: our own pictures, no words, nothing from another host, and no pack meant for stories', () => {
  expect(mapStickerPack({ id: 3, name: 'Eid', nameBn: 'ঈদ', chat: 'DEFAULT', stickers: [{ text: '🌙' }, { url: 'x' }, { url: 'https://evil.test/stickers/a.png' }, { url: 'https://cdn.hopenity.com/stickers/3/a.png', motion: 'beat' }, '🕌'] }))
    .toMatchObject({ id: '3', name: 'Eid', nameBn: 'ঈদ', on: true, emoji: 'https://cdn.hopenity.com/stickers/3/a.png?sticker=beat', stickers: ['https://cdn.hopenity.com/stickers/3/a.png?sticker=beat'] });
  expect(mapStickerPack({ id: 5, chat: 'OFF', stickers: [pic] })).toBeNull();
  expect(mapStickerPack({ id: 4, stickers: [{ url: 'x' }] })).toBeNull();
});
it('store and installed ids come from the server', async () => {
  // The app's own packs are there from the first moment, added, and never sent to the server.
  const own = ['hope', 'biral', 'bhalu', 'chhana', 'bagha'];
  const now = jest.spyOn(Date, 'now').mockReturnValue(1e12);
  expect(getStickerPacks().map(p => p.id)).toEqual(own);
  expect(getInstalledPackIds()).toEqual(own);
  reply(200, { packs: [{ id: 1, name: 'A', chat: 'STORE', stickers: [pic] }, { id: 2, name: 'B', chat: 'STORE', stickers: [pic] }] });
  reply(200, { packIds: [1] });
  expect(await refreshStickers()).toBe(true);
  expect(getInstalledPackIds()).toEqual([...own, '1']);
  reply(200, {});
  expect(setPackInstalled('2', true)).toEqual([...own, '1', '2']);
  expect(lastUrl()).toBe('https://api.test/api/v2/me/sticker-packs');
  // One of ours can be taken away and brought back, on this phone only.
  const calls = fetchMock.mock.calls.length;
  expect(setPackInstalled('bhalu', false)).not.toContain('bhalu');
  expect(setPackInstalled('bhalu', true)).toContain('bhalu');
  expect(fetchMock.mock.calls).toHaveLength(calls);
  // Once the team turns its own packs on for everyone, they take the place of the built-in ones.
  now.mockReturnValue(1e12 + 61_000);
  reply(200, { packs: [{ id: 9, name: 'Team', chat: 'DEFAULT', stickers: [pic] }, { id: 1, name: 'A', chat: 'STORE', stickers: [pic] }] });
  reply(200, { packIds: [1] });
  await refreshStickers();
  expect(getInstalledPackIds()).toEqual(['9', '1']);
  now.mockRestore();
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

it('shows the last trending GIFs at once and asks the server only once', async () => {
  reply(200, { items: [{ id: 'g', url: 'https://media.giphy.com/media/a/giphy.gif', width: 2, height: 1 }], nextCursor: '24' });
  const calls = fetchMock.mock.calls.length;
  const [a, b] = await Promise.all([loadGifs(''), loadGifs('')]);
  expect(a).toBe(b);
  expect(savedGifs('')?.items).toHaveLength(1);
  expect((await loadGifs('')).next).toBe('24');
  expect(fetchMock.mock.calls.length).toBe(calls + 1);
  // The next run of the app: the GIF tab and its GIFs are there before the server has answered.
  jest.isolateModules(() => {
    const again = require('../expression') as typeof import('../expression');
    expect(again.gifsAvailable()).toBe(true);
    expect(again.savedGifs('')?.items).toHaveLength(1);
  });
});

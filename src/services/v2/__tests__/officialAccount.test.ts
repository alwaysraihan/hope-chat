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

import { __resetOfficial, formatCount, getOfficialAccount, getOfficialUpdates, mapOfficialUpdate, markOfficialRead, myOfficialReactions, officialAvailable, onOfficialChanged, refreshOfficial, setOfficialPref, toggleOfficialReaction } from '../officialAccount';

beforeEach(() => __resetOfficial());
it('formats counts', () => { expect(formatCount(1234)).toBe('1.2K'); expect(formatCount(640)).toBe('640'); });
it('maps an update card', () => {
  const u = mapOfficialUpdate({ id: 4, createdAt: new Date().toISOString(), category: 'safety', title: 'T', body: 'B', action: { label: 'Go', deepLink: 'hopechat://booking' }, reactions: [{ emoji: '🙏', count: 4300 }] });
  expect(u).toMatchObject({ id: '4', category: 'safety', kicker: 'Safety', action: { label: 'Go', link: 'hopechat://booking' }, reactions: [{ emoji: '🙏', count: '4.3K' }] });
});
it('release with no server: nothing is shown', () => {
  expect(officialAvailable()).toBe(false);
  expect(getOfficialUpdates()).toEqual([]);
  expect(getOfficialAccount().lastPreview).toBe('');
});
it('refresh fills the cache, keeping my reactions', async () => {
  reply(200, { name: 'HopeChat', lastPreview: 'Hi', unread: 2, muted: true });
  reply(200, [{ id: 'a', createdAt: new Date().toISOString(), category: 'tips', title: 'x', body: 'y', reactions: [], myReactions: ['❤️'] }]);
  reply(200, { product: false });
  expect(await refreshOfficial()).toBe(true);
  expect(officialAvailable()).toBe(true);
  expect(getOfficialAccount()).toMatchObject({ lastPreview: 'Hi', unread: 2 });
  expect(getOfficialUpdates()).toHaveLength(1);
  expect(myOfficialReactions('a')).toEqual(['❤️']);
  expect(lastUrl()).toBe('https://api.test/api/v2/official/preferences');
});
it('a reaction the server refuses is undone; safety pref is never sent', async () => {
  reply(200, { name: 'HopeChat' }); reply(200, []); reply(404); reply(404);
  await refreshOfficial();
  fetchMock.mockClear();
  reply(500, { code: 'X' });
  expect(toggleOfficialReaction('a', '❤️')).toBe(true);
  await new Promise(r => setTimeout(r, 0));
  expect(myOfficialReactions('a')).toEqual([]);
  expect(setOfficialPref('safety', false).safety).toBe(true);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it('opening the account clears the badge and tells the server once', async () => {
  reply(200, { unread: 2 }); reply(200, []); reply(200, {});
  await refreshOfficial();
  const seen = jest.fn();
  const off = onOfficialChanged(seen);
  reply(200, { unread: 0 });
  markOfficialRead();
  markOfficialRead();
  off();
  expect(getOfficialAccount().unread).toBe(0);
  expect(seen).toHaveBeenCalledTimes(1);
  expect(lastInit().method).toBe('PUT');
  expect(lastUrl()).toContain('/api/v2/official/read');
});
it('an unsent update leaves the list on the next refresh', async () => {
  reply(200, { unread: 1, lastPreview: 'New: x' }); reply(200, [{ id: 1, category: 'product', title: 'x', body: 'y' }]); reply(200, {});
  await refreshOfficial();
  expect(getOfficialUpdates()).toHaveLength(1);
  reply(200, { unread: 0, lastPreview: '' }); reply(200, []); reply(200, {});
  await refreshOfficial();
  expect(getOfficialUpdates()).toEqual([]);
  expect(getOfficialAccount().lastPreview).toBe('');
});

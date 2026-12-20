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
beforeEach(() => { fetchMock.mockReset(); mocks = false; });

import { fetchPins, getPins } from '../pinnedMessages';
import { fetchMentions, getMentions } from '../interactive';

it('pins: failure is told apart from an empty list', async () => {
  reply(500); expect(await fetchPins('3')).toEqual({ ok: false });
  reply(404); expect(await fetchPins('3')).toEqual({ ok: false });
  reply(200, []); expect(await fetchPins('3')).toEqual({ ok: true, pins: [] });
  reply(500); expect(await getPins('3')).toEqual([]);
});
it('pins: sample data only behind the mock flag', async () => {
  mocks = true; reply(404);
  const r = await fetchPins('mock');
  expect(r.ok).toBe(true);
});
it('mentions: failure is told apart from an empty list', async () => {
  reply(500); expect(await fetchMentions('c1')).toEqual({ ok: false });
  reply(200, []); expect(await fetchMentions('c1')).toEqual({ ok: true, items: [] });
  reply(500); expect(await getMentions('c1')).toEqual([]);
});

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

import { fetchCallHistory, mapCallItem } from '../callHistory';

it('maps a call row, both spellings, and only incoming unanswered calls are missed', () => {
  expect(mapCallItem({ id: 1, conversationId: 9, peer: { name: 'Ann' }, kind: 'video', direction: 'in', status: 'missed', startedAt: '2026-01-01T00:00:00Z', durationSec: 0 }))
    .toMatchObject({ id: '1', conversationId: '9', name: 'Ann', kind: 'video', direction: 'incoming', missed: true, durationSec: undefined });
  expect(mapCallItem({ id: 2, direction: 'outgoing', status: 'no_answer', startedAt: '2026-01-01T00:00:00Z', durationSec: 30 })).toMatchObject({ direction: 'outgoing', missed: false, durationSec: 30 });
});
it('reads pages through the cursor', async () => {
  reply(200, { items: [{ id: 1, direction: 'out', status: 'answered', startedAt: '2026-01-01T00:00:00Z' }], nextCursor: 'c2' });
  reply(200, { items: [{ id: 2, direction: 'in', status: 'answered', startedAt: '2026-01-02T00:00:00Z' }], nextCursor: null });
  const r = await fetchCallHistory();
  expect(r.map(x => x.id)).toEqual(['1', '2']);
  expect(lastUrl()).toBe('https://api.test/api/v2/calls?filter=all&cursor=c2');
});
it('a failed first page rejects (never an empty list); a later page failing keeps the first', async () => {
  reply(500); await expect(fetchCallHistory()).rejects.toThrow();
  reply(200, { items: [{ id: 1, direction: 'out', status: 'answered', startedAt: '2026-01-01T00:00:00Z' }], nextCursor: 'c2' });
  reply(500);
  expect((await fetchCallHistory()).map(x => x.id)).toEqual(['1']);
  reply(200, { items: [] }); expect(await fetchCallHistory()).toEqual([]);
});
it('missing endpoint: error in release, sample in dev', async () => {
  reply(404); await expect(fetchCallHistory()).rejects.toThrow();
  mocks = true; reply(404); expect((await fetchCallHistory()).length).toBeGreaterThan(0);
});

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

import { fetchMockAlerts, mapAlert } from '../alerts';

const row = { id: 7, category: 'calls', created_at: new Date(Date.now() - 5 * 60_000).toISOString(), actor: { name: 'Tanvir' }, text: 'Tanvir missed call', action: { label: 'Call back', route: 'NewChat', params: { a: 1 } } };
it('maps a row, bolds the actor, drops rows without action or known category', () => {
  expect(mapAlert(row)).toMatchObject({ id: '7', category: 'calls', text: '*Tanvir* missed call', agoMin: 5, actionLabel: 'Call back', route: 'NewChat', tone: 'secondary' });
  expect(mapAlert({ ...row, category: 'other' })).toBeNull();
  expect(mapAlert({ ...row, action: null })).toBeNull();
});
it('asks once per category and merges', async () => {
  reply(200, [row]); reply(200, []); reply(200, []); reply(200, []);
  const r = await fetchMockAlerts();
  expect(r).toHaveLength(1);
  expect(fetchMock.mock.calls.map(c => c[0])).toContain('https://api.test/api/v1/notifications?category=bookings');
});
it('nothing in release when the endpoint is missing', async () => {
  for (let i = 0; i < 4; i++) reply(404);
  expect(await fetchMockAlerts()).toEqual([]);
});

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

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
import { listOtherDevices, mapSession, signOutDevice } from '../devices';

it('maps sessions and drops this phone', () => {
  expect(mapSession({ id: 's1', deviceName: 'Chrome', platform: 'web', city: 'Dhaka', lastUsedAt: new Date(Date.now() - 3 * 3600e3).toISOString(), current: false }))
    .toMatchObject({ id: 's1', name: 'Chrome', kind: 'web', place: 'Dhaka', lastUsed: 'last used 3 hours ago' });
  expect(mapSession({ id: 's2', current: true })).toBeNull();
});
it('lists and revokes through the sessions endpoint', async () => {
  reply(200, [{ id: 's1', deviceName: 'iPad', platform: 'ios' }, { id: 's2', current: true }]);
  expect((await listOtherDevices()).map(d => d.id)).toEqual(['s1']);
  expect(lastUrl()).toBe('https://api.test/api/v1/auth/sessions');
  reply(200, {}); expect(await signOutDevice('s1')).toBe(true);
  expect(lastUrl()).toBe('https://api.test/api/v1/auth/sessions/s1'); expect(lastInit().method).toBe('DELETE');
});
it('release: missing endpoint means no other devices and no fake sign-out', async () => {
  reply(404); expect(await listOtherDevices()).toEqual([]);
  reply(404); expect(await signOutDevice('s1')).toBe(false);
});

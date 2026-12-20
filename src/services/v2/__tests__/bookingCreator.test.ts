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

import { daysOffLabel, getBookingRules, getHandledForYou, getRequestDeadline, mapHandled, mapRules, parseDayOff, saveBookingRules, suggestAnotherTime } from '../bookingCreator';

it('maps rules and day-off ranges both ways', () => {
  expect(mapRules({ autoConfirm: false, windowDays: 30, paused: true, daysOff: [{ from: '2026-03-30', to: '2026-03-31' }, '2026-04-02'] }))
    .toMatchObject({ autoConfirm: false, windowDays: 30, paused: true, minNoticeHours: 2, daysOff: ['2026-03-30 to 2026-03-31', '2026-04-02'] });
  expect(daysOffLabel({ from: '2026-03-30', to: '2026-03-30' })).toBe('2026-03-30');
  expect(parseDayOff('2026-03-30 to 2026-03-31')).toEqual({ from: '2026-03-30', to: '2026-03-31' });
  expect(parseDayOff('Eid')).toBeNull();
});
it('loads and saves rules; free-text days off are refused, not faked', async () => {
  reply(200, { autoConfirm: true });
  expect((await getBookingRules())?.autoConfirm).toBe(true);
  expect(lastUrl()).toBe('https://api.test/api/v1/premium-calls/rules');
  reply(200, {});
  expect(await saveBookingRules({ daysOff: ['2026-03-30'], paused: true })).toBe(true);
  expect(JSON.parse(lastInit().body)).toEqual({ daysOff: [{ from: '2026-03-30', to: '2026-03-30' }], paused: true });
  fetchMock.mockClear();
  expect(await saveBookingRules({ daysOff: ['Eid'] })).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
  reply(404); expect(await saveBookingRules({ paused: false })).toBe(false);
  reply(404); expect(await getBookingRules()).toBeNull();
});
it('handled-for-you rows', async () => {
  expect(mapHandled([{ kind: 'reminders', count: 36 }, { kind: 'refunds', count: 0 }, { kind: 'other', count: 3 }, { kind: 'payouts', count: 1, detail: 'ok' }]))
    .toMatchObject([{ title: '36 reminders sent' }, { title: '1 call paid to your balance', subtitle: 'ok' }]);
  reply(200, [{ kind: 'changes', count: 2 }]);
  expect((await getHandledForYou())[0].title).toBe('2 time changes');
  reply(404); expect(await getHandledForYou()).toEqual([]);
});
it('deadline comes from the booking; suggest-times needs the server', async () => {
  expect(getRequestDeadline({ respondBy: '2026-01-01T00:00:00Z' })).toBe('2026-01-01T00:00:00Z');
  expect(getRequestDeadline({ respondBy: null })).toBeNull();
  reply(200, {}); expect(await suggestAnotherTime(5)).toBe(true);
  expect(lastUrl()).toBe('https://api.test/api/v1/premium-calls/bookings/5/suggest-times');
  reply(404); expect(await suggestAnotherTime(5)).toBe(false);
});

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

import { cancelBookingNow, cancelIsInstant, fetchRefundPreview, getCreatorBookingMeta, getCreatorBookingMetaSync, getCreatorPresence, mapCreatorMeta, mapRefundPreview, nextFreeFromIso, rescheduleBooking, submitBookingRating } from '../bookingCaller';

const booking: any = { id: 5, totalAmount: 10, status: 'CONFIRMED', scheduledAt: new Date(Date.now() + 5 * 3600e3).toISOString(), durationMinutes: 15 };

it('maps the creator profile and caches it for the sync reader', async () => {
  reply(200, { autoConfirm: false, ratingAvg: 4.8, callsCount: 12, policy: { freeChangeHours: 4, noShowMinutes: 15 } });
  const m = await getCreatorBookingMeta('u1');
  expect(m).toMatchObject({ autoConfirm: false, rating: 4.8, callsCount: 12, freeChangeHours: 4, noShowMinutes: 15, fullRefundHours: 2 });
  expect(lastUrl()).toBe('https://api.test/api/v1/premium-calls/profile/u1');
  expect(getCreatorBookingMetaSync('u1')).toEqual(m);
  expect(mapCreatorMeta({}, m).rating).toBeNull();
});
it('release: no invented rating when the server has none', async () => {
  reply(404);
  expect(await getCreatorBookingMeta('u2')).toMatchObject({ rating: null, callsCount: 0 });
});
it('refund preview from the server', async () => {
  expect(mapRefundPreview({ refundAmount: 5, reason: 'half' }, booking)).toMatchObject({ fraction: 0.5, full: false, reason: 'half' });
  reply(200, { refundAmount: 10, fraction: 1, reason: 'all' });
  expect(await fetchRefundPreview(booking)).toMatchObject({ full: true });
  expect(cancelIsInstant()).toBe(true);
});
it('cancel: instant when the server does it, else the old request', async () => {
  reply(200, {});
  expect(await cancelBookingNow(5, 'x', 't')).toMatchObject({ ok: true, instant: true });
  expect(lastUrl()).toBe('https://api.test/api/v1/premium-calls/bookings/5/cancel');
  reply(409); // a real refusal is shown, not retried as a request
  expect(await cancelBookingNow(5, 'x', 't')).toMatchObject({ ok: false });
});
it('reschedule and rating', async () => {
  reply(200, {}); expect((await rescheduleBooking(5, 'iso', 't')).ok).toBe(true);
  expect(lastInit().method).toBe('PATCH');
  reply(409); expect((await rescheduleBooking(5, 'iso', 't')).message).toMatch(/just taken/);
  reply(404); expect((await rescheduleBooking(5, 'iso', 't')).ok).toBe(false);
  reply(200, {}); expect((await submitBookingRating(5, 4, ['Kind'], 't')).ok).toBe(true);
  expect(JSON.parse(lastInit().body)).toEqual({ stars: 4, tags: ['Kind'] });
  reply(404); expect((await submitBookingRating(5, 4, [], 't')).ok).toBe(false);
});
it('presence and next free label', async () => {
  reply(200, { online: true }); expect(await getCreatorPresence('u1')).toEqual({ online: true });
  reply(404); expect(await getCreatorPresence('u1')).toEqual({ online: false });
  expect(nextFreeFromIso(new Date(Date.now() - 1000).toISOString())).toBe('Free now');
});

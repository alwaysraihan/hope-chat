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

import { getMySendState, sendStateCopy, sendStateFrom, sendStateFromRefusal, emitSendBlocked, onSendBlocked } from '../groupAdmin';

const later = Date.now() + 3600e3;
it('members are read-only in announcement mode or while muted; admins never are', () => {
  expect(sendStateFrom('MEMBER', 'ALL', null)).toEqual({ canSend: true });
  expect(sendStateFrom('MEMBER', 'ADMINS', null)).toEqual({ canSend: false, reason: 'announcement' });
  expect(sendStateFrom('ADMIN', 'ADMINS', later)).toEqual({ canSend: true });
  expect(sendStateFrom('MEMBER', 'ALL', later)).toMatchObject({ canSend: false, reason: 'muted' });
  expect(sendStateFrom('MEMBER', 'ALL', Date.now() - 1)).toEqual({ canSend: true });
});
it('copy', () => {
  expect(sendStateCopy({ canSend: false, reason: 'announcement' })).toBe('Only admins can send messages');
  expect(sendStateCopy({ canSend: false, reason: 'muted', mutedUntil: later })).toMatch(/^You're muted until /);
  expect(sendStateCopy({ canSend: false, reason: 'muted', mutedUntil: Infinity })).toBe("You're muted in this group");
  expect(sendStateCopy({ canSend: true })).toBeNull();
});
it('refusals ANNOUNCEMENT_ONLY and MUTED lock the composer; slow mode does not', () => {
  expect(sendStateFromRefusal(403, { code: 'ANNOUNCEMENT_ONLY' })).toEqual({ canSend: false, reason: 'announcement' });
  expect(sendStateFromRefusal(403, { code: 'MUTED', mutedUntil: new Date(later).toISOString() })).toMatchObject({ reason: 'muted', mutedUntil: later });
  expect(sendStateFromRefusal(429, { retryAfterSeconds: 5 })).toBeNull();
});
it('reads role, setting and my mute from the group', async () => {
  reply(200, { myRole: 'MEMBER', permissions: { whoCanSend: 'ALL' } });
  reply(200, { members: [{ userId: 'other' }, { userId: 'me', mutedUntil: new Date(later).toISOString() }], nextCursor: null });
  expect(await getMySendState('7', 'me')).toMatchObject({ canSend: false, reason: 'muted' });
  reply(200, { myRole: 'OWNER', permissions: { whoCanSend: 'ADMINS' } });
  expect(await getMySendState('7', 'me')).toEqual({ canSend: true });
  reply(200, { myRole: 'MEMBER', permissions: { whoCanSend: 'ADMINS' } });
  reply(200, { members: [{ userId: 'me', mutedUntil: null }], nextCursor: null });
  expect(await getMySendState('7', 'me')).toEqual({ canSend: false, reason: 'announcement' });
  reply(404); expect(await getMySendState('7', 'me')).toEqual({ canSend: true });
});
it('the open thread hears about a refusal', () => {
  const seen: any[] = [];
  const off = onSendBlocked('9', s => seen.push(s));
  emitSendBlocked('9', { canSend: false, reason: 'announcement' }); off(); emitSendBlocked('9', { canSend: false, reason: 'announcement' });
  expect(seen).toHaveLength(1);
});

/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('../../../config/env', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../../../redux/store', () => ({ store: { getState: () => ({ auth: { token: 'tok' } }) } }));
let mocks = false;
jest.mock('../mockFlag', () => ({ get V2_MOCKS_ENABLED() { return mocks; } }));

const fetchMock = jest.fn();
(globalThis as any).fetch = fetchMock;
const reply = (status: number, responseObject: any = null) => fetchMock.mockResolvedValueOnce({
  ok: status >= 200 && status < 300, status, json: async () => ({ responseObject, message: 'm' }),
});

import { getAdminRights, getGroupActions, getJoinRequests, muteMember, setAdminRights, updateGroupPermissions, DEFAULT_RIGHTS } from '../groupAdmin';
import { getPins, pinMessage, unpinMessage } from '../pinnedMessages';
import { mapFailure, sendRefusalCopy } from '../v2Http';

beforeEach(() => { fetchMock.mockReset(); mocks = false; });
const msg = { messageId: '9', text: 't', senderName: 's' };
const pinOpts = { scope: 'EVERYONE' as const, duration: '7d' as const };

describe('real responses are mapped', () => {
  it('admin rights and join requests', async () => {
    reply(200, [{ userId: 'u1', rights: { pin: true } }]);
    expect((await getAdminRights('1', 'u1')).pin).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/v2/groups/1/admins');
    reply(200, [{ id: 5, userId: 'u2', name: 'Ann', createdAt: new Date().toISOString() }]);
    const r = await getJoinRequests('1');
    expect(r[0]).toMatchObject({ id: '5', userId: 'u2', name: 'Ann' });
  });
  it('actions', async () => {
    reply(200, { actions: [{ id: '1', action: 'PIN', kind: 'Messages', text: 'pinned a message', by: 'Owner', createdAt: new Date().toISOString() }] });
    const a = await getGroupActions('1');
    expect(a[0]).toMatchObject({ icon: 'pin', kind: 'Messages', by: 'Owner', day: 'Today', text: 'The owner pinned a message' });
  });
  it('pins', async () => {
    reply(200, [{ messageId: 7, scope: 'EVERYONE', expiresAt: null, createdAt: new Date().toISOString(), preview: 'hello' }]);
    const p = await getPins('3');
    expect(p[0]).toMatchObject({ messageId: '7', text: 'hello', scope: 'EVERYONE' });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/v2/chats/3/pins');
  });
  it('mute uses PUT then DELETE', async () => {
    reply(200, { mutedUntil: null }); expect(await muteMember('1', 'u', '1h')).toEqual({ ok: true });
    reply(200, {}); await muteMember('1', 'u', null);
    expect(fetchMock.mock.calls.map(c => c[1].method)).toEqual(['PUT', 'DELETE']);
  });
});

describe('404 falls back', () => {
  it('release: empty / unavailable, never throws', async () => {
    reply(404); expect(await getJoinRequests('1')).toEqual([]);
    reply(501); expect(await getGroupActions('1')).toEqual([]);
    reply(404); expect(await getPins('3')).toEqual([]);
    reply(404); expect(await setAdminRights('1', 'u', DEFAULT_RIGHTS)).toEqual({ ok: false, reason: 'unavailable' });
    reply(404); expect(await pinMessage('3', msg, pinOpts)).toEqual({ ok: false, reason: 'unavailable' });
    reply(404); expect(await unpinMessage('3', '9')).toBe(false);
    fetchMock.mockRejectedValueOnce(new Error('net')); expect(await updateGroupPermissions('1', { slowModeSeconds: 10 })).toEqual({ ok: false, reason: 'unavailable' });
    reply(404); expect(await getAdminRights('1', 'u')).toEqual(DEFAULT_RIGHTS);
  });
  it('dev with mocks: sample data', async () => {
    mocks = true;
    reply(404); expect((await getJoinRequests('1')).length).toBe(3);
    reply(404); expect((await getGroupActions('1')).length).toBe(6);
    reply(404); expect(await pinMessage('mock', msg, pinOpts)).toEqual({ ok: true });
    reply(404); expect((await getPins('mock')).length).toBe(1);
  });
});

describe('error codes', () => {
  it('pins', async () => {
    reply(409); fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ responseObject: { code: 'PIN_LIMIT' } }) });
    expect(await pinMessage('3', msg, pinOpts)).toEqual({ ok: false, reason: 'limit' });
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ responseObject: { code: 'PIN_DENIED' } }) });
    expect(await pinMessage('3', msg, pinOpts)).toEqual({ ok: false, reason: 'denied' });
  });
  it('muted, announcement, slow mode', () => {
    const f = (status: number, errorBody: any) => mapFailure({ status, unavailable: false, errorBody, message: '' });
    expect(f(403, { code: 'MUTED', mutedUntil: '2030-01-01T00:00:00.000Z' })).toEqual({ ok: false, reason: 'muted', mutedUntil: Date.parse('2030-01-01T00:00:00.000Z') });
    expect(f(403, { code: 'MUTED', mutedUntil: '9999-12-31T00:00:00.000Z' })).toMatchObject({ mutedUntil: Infinity });
    expect(f(403, { code: 'ANNOUNCEMENT_ONLY' })).toEqual({ ok: false, reason: 'announcement_only' });
    expect(f(429, { code: 'SLOW_MODE', retryAfterSeconds: 12 })).toEqual({ ok: false, reason: 'slow_mode', retryAfterSeconds: 12 });
    expect(f(403, null)).toMatchObject({ reason: 'forbidden' });
    expect(sendRefusalCopy(429, { retryAfterSeconds: 5 })).toMatch('5 seconds');
    expect(sendRefusalCopy(500, null)).toBeNull();
  });
  it('write failure maps through the adapter', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ message: 'no', responseObject: null }) });
    expect(await setAdminRights('1', 'u', DEFAULT_RIGHTS)).toMatchObject({ ok: false, reason: 'forbidden' });
  });
});

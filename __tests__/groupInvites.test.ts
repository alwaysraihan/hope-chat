const mockV2 = jest.fn();
jest.mock('../src/services/v2/v2Http', () => ({ v2Request: (...a: unknown[]) => mockV2(...a), mutedUntilMs: () => null }));
jest.mock('../src/config/env', () => ({ API_BASE_URL: 'https://api.test' }));

import { answerGroupInvite, clearGroupInvites, groupInvites, refreshGroupInvites } from '../src/services/v2/groupInvites';
import { addGroupMember, createGroup, notifyGroupCall } from '../src/services/groupService';

const reply = (over: object) => ({ ok: true, status: 200, unavailable: false, data: null, errorBody: null, message: '', ...over });
const two = reply({ data: { invites: [{ groupId: 7, groupName: 'Batch 19', memberCount: 3, invitedByName: 'Rafi' }, { groupId: 8 }] } });
const http = (status: number, responseObject: unknown, message = '') => {
  (globalThis as any).fetch = jest.fn(async () => ({ ok: status < 400, status, json: async () => ({ responseObject, message }) }));
};

beforeEach(() => { mockV2.mockReset(); clearGroupInvites(); });

describe('group invites', () => {
  it('keeps what is shown when a refresh fails, and drops it for another account', async () => {
    mockV2.mockResolvedValueOnce(two);
    await refreshGroupInvites();
    expect(groupInvites().map(i => i.groupId)).toEqual(['7', '8']);
    mockV2.mockResolvedValueOnce(reply({ ok: false, status: 0 }));
    expect(await refreshGroupInvites()).toBe(false);
    expect(groupInvites()).toHaveLength(2);
    clearGroupInvites();
    expect(groupInvites()).toEqual([]);
  });

  it('a slow answer for the last account never fills the next one', async () => {
    let finish: (v: unknown) => void = () => {};
    mockV2.mockReturnValueOnce(new Promise(r => { finish = r; }));
    const slow = refreshGroupInvites();
    clearGroupInvites();
    finish(two);
    await slow;
    expect(groupInvites()).toEqual([]);
  });

  it('a double tap sends one request and the card leaves', async () => {
    mockV2.mockResolvedValueOnce(two);
    await refreshGroupInvites();
    mockV2.mockResolvedValue(reply({ data: { status: 'JOINED' } }));
    const [a, b] = await Promise.all([answerGroupInvite('7', 'accept'), answerGroupInvite('7', 'accept')]);
    expect(mockV2).toHaveBeenCalledTimes(2);
    expect([a, b]).toEqual([{ ok: true, waiting: false }, { ok: true, waiting: false }]);
    expect(groupInvites().map(i => i.groupId)).toEqual(['8']);
  });

  it('no connection or a full group keeps the card; an invite that is gone leaves', async () => {
    mockV2.mockResolvedValueOnce(two);
    await refreshGroupInvites();
    mockV2.mockResolvedValueOnce(reply({ ok: false, status: 0 }));
    expect(await answerGroupInvite('7', 'accept')).toMatchObject({ ok: false, gone: false });
    mockV2.mockResolvedValueOnce(reply({ ok: false, status: 409, message: 'This group is full right now. Try again later.' }));
    expect(await answerGroupInvite('7', 'accept')).toMatchObject({ message: 'This group is full right now. Try again later.' });
    expect(groupInvites()).toHaveLength(2);
    mockV2.mockResolvedValueOnce(reply({ ok: false, status: 404, message: 'This invite is no longer available' }));
    await answerGroupInvite('7', 'decline');
    expect(groupInvites().map(i => i.groupId)).toEqual(['8']);
  });
});

describe('adding people and calling', () => {
  it('says added only when the person is in the group', async () => {
    http(200, { id: '7' }); expect(await addGroupMember('7', 'u', 't')).toBe('added');
    http(200, { status: 'INVITED' }); expect(await addGroupMember('7', 'u', 't')).toBe('invited');
    http(200, { status: 'PENDING' }); expect(await addGroupMember('7', 'u', 't')).toBe('waiting');
    http(403, { code: 'INVITE_DECLINED' }); expect(await addGroupMember('7', 'u', 't')).toBe('declined');
    http(403, null); expect(await addGroupMember('7', 'u', 't')).toBe('failed');
  });

  it('a new group names who was only invited; an older server names nobody', async () => {
    http(201, { id: 5, invitedUserIds: ['a'] }); expect((await createGroup('G', ['a'], 't'))?.invitedUserIds).toEqual(['a']);
    http(201, { id: 5 }); expect((await createGroup('G', ['a'], 't'))?.invitedUserIds).toEqual([]);
  });

  it('a refused call says why instead of opening the call screen; other errors stay as before', async () => {
    const p = { groupId: '7', liveKitRoom: 'r', callKind: 'audio' as const, token: 't' };
    http(403, { code: 'CALLS_ADMINS_ONLY' }, 'Only admins can start calls in this group');
    expect(await notifyGroupCall(p)).toEqual({ refused: true, full: false, message: 'Only admins can start calls in this group' });
    http(409, { full: true }, 'Full'); expect(await notifyGroupCall(p)).toMatchObject({ refused: true, full: true });
    http(500, null); expect(await notifyGroupCall(p)).toBeNull();
    http(200, { liveKitRoom: 'live', joinedExisting: true }); expect(await notifyGroupCall(p)).toEqual({ liveKitRoom: 'live', joinedExisting: true });
  });
});

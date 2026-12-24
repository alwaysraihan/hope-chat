import { respondToFriendRequest } from '../src/services/friendsService';

jest.mock('../src/config/env', () => ({ API_BASE_URL: 'https://api.test' }));

const reply = (status: number, responseObject: unknown = null) => ({
  ok: status < 300,
  status,
  json: async () => ({ responseObject }),
});
const pending = { status: 'PENDING', id: 9, requesterId: 'them' };
const run = (action: 'accept' | 'reject', friendshipId: number | null = 9) =>
  respondToFriendRequest({ action, actorUserId: 'them', friendshipId, token: 'x' });

describe('respondToFriendRequest', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    (globalThis as any).fetch = fetchMock;
  });
  const methods = () => fetchMock.mock.calls.map(c => c[1]?.method ?? 'GET');

  it('accepts in one call', async () => {
    fetchMock.mockResolvedValueOnce(reply(200));
    await expect(run('accept')).resolves.toBe('friends');
    expect(methods()).toEqual(['PATCH']);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ friendshipId: 9 });
  });
  it('treats a request already accepted elsewhere as friends', async () => {
    fetchMock.mockResolvedValueOnce(reply(400)).mockResolvedValueOnce(reply(200, { status: 'ACCEPTED', id: 9 }));
    await expect(run('accept')).resolves.toBe('friends');
  });
  it('never deletes an accepted friendship on reject', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { status: 'ACCEPTED', id: 9 }));
    await expect(run('reject')).resolves.toBe('friends');
    expect(methods()).toEqual(['GET']);
  });
  it('rejects a pending request, and accepts that it is already gone', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, pending)).mockResolvedValueOnce(reply(200));
    await expect(run('reject')).resolves.toBe('removed');
    expect(methods()).toEqual(['GET', 'DELETE']);
    fetchMock.mockReset().mockResolvedValueOnce(reply(200, { status: 'NONE' }));
    await expect(run('reject')).resolves.toBe('removed');
  });
  it('throws when the server refuses and the request is still waiting', async () => {
    fetchMock.mockResolvedValueOnce(reply(429)).mockResolvedValueOnce(reply(200, pending)).mockResolvedValueOnce(reply(429));
    await expect(run('accept')).rejects.toThrow();
    fetchMock.mockReset().mockRejectedValue(new Error('offline'));
    await expect(run('reject')).rejects.toThrow();
  });
});

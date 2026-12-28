import { Alert } from 'react-native';

jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined }) }));
jest.mock('react-native-fs', () => ({}));
jest.mock('react-native-compressor', () => ({ Image: {}, Video: {} }));
jest.mock('../src/services/e2ee/encryptedMedia', () => ({ sealFile: jest.fn() }));
jest.mock('../src/services/e2ee/sealForChat', () => ({ chatSupportsEncryptedMedia: jest.fn() }));
jest.mock('../src/context/ChatsContext', () => ({ RELOAD_CHAT_LIST_EVENT: 'reload' }));
const mockShow = jest.fn();
jest.mock('../src/components/Toast', () => ({ Toast: { show: (...a: unknown[]) => mockShow(...a) } }));

import { ordinaryChatWith } from '../src/services/bookingChat';
import { openablePeerChatId } from '../src/utils/openPeerChat';
import { openedPeer } from '../src/services/openedPeers';

const reply = (status: number, body: object) => ({ ok: status < 400, status, json: async () => body });
const fetchMock = jest.fn();
const person = { userId: 'u1', name: 'Kawsar', token: 't' };
/** Answers the unblock question by pressing the button with this label. */
const press = (label: string) =>
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find(b => b.text === label)?.onPress?.());

beforeEach(() => {
  jest.restoreAllMocks();
  mockShow.mockClear();
  fetchMock.mockReset();
  (globalThis as any).fetch = fetchMock;
});

it('gives the real chat id', async () => {
  fetchMock.mockResolvedValueOnce(reply(200, { responseObject: { id: 5 } }));
  expect(await openablePeerChatId(person)).toBe('5');
  expect(mockShow).not.toHaveBeenCalled();
});

it('never gives the user id when refused or offline, and says why', async () => {
  fetchMock.mockResolvedValueOnce(reply(403, { message: "You can't message this person.", responseObject: { reason: 'CHAT_UNAVAILABLE' } }));
  expect(await openablePeerChatId(person)).toBeNull();
  expect(mockShow).toHaveBeenLastCalledWith("You can't message this person.", 'error');
  fetchMock.mockRejectedValueOnce(new Error('offline'));
  expect(await openablePeerChatId(person)).toBeNull();
  fetchMock.mockResolvedValueOnce(reply(500, { message: 'Failed to get chat' }));
  expect(await openablePeerChatId(person)).toBeNull();
  expect(mockShow).toHaveBeenLastCalledWith("Couldn't open the chat. Please try again.", 'error');
});

it('someone you blocked: unblock, then open', async () => {
  press('Unblock');
  fetchMock
    .mockResolvedValueOnce(reply(403, { message: 'x', responseObject: { reason: 'BLOCKED_BY_YOU' } }))
    .mockResolvedValueOnce(reply(200, {}))
    .mockResolvedValueOnce(reply(200, { responseObject: { id: 66599 } }));
  expect(await openablePeerChatId(person)).toBe('66599');
  expect(fetchMock.mock.calls[1][0]).toMatch(/\/users\/unblock$/);
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ blockedId: 'u1' });
});

it('someone you blocked: cancel changes nothing', async () => {
  press('Cancel');
  fetchMock.mockResolvedValueOnce(reply(403, { message: 'x', responseObject: { reason: 'BLOCKED_BY_YOU' } }));
  expect(await openablePeerChatId(person)).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(mockShow).not.toHaveBeenCalled();
});

it("a page's chat is not the chat with the person who runs it", () => {
  const row = (id: string, over: object = {}) => ({ id, peerUserId: 'u1', ...over }) as any;
  expect(ordinaryChatWith([row('131814', { peerPageId: '12550' }), row('5')], 'u1')?.id).toBe('5');
  expect(ordinaryChatWith([row('131814', { peerPageId: '12550' })], 'u1')).toBeUndefined();
});

it('remembers who the chat is with and which system it is in, but not for a page', async () => {
  fetchMock.mockResolvedValueOnce(reply(200, { responseObject: { id: 70, conversationKey: 'user:a|user:b' } }));
  await openablePeerChatId(person);
  expect(openedPeer('70')).toEqual({ userId: 'u1', name: 'Kawsar', isV1Chat: true });
  fetchMock.mockResolvedValueOnce(reply(200, { responseObject: { id: 71, conversationKey: 'k' } }));
  await openablePeerChatId({ ...person, targetPageId: '9' });
  expect(openedPeer('71')).toBeUndefined();
});

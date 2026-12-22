const mockSend = jest.fn();
jest.mock('../src/services/chatService', () => ({
  sendHopenityChatMessageResult: (...a: any[]) => mockSend(...a),
}));
const mockSeal = jest.fn();
jest.mock('../src/services/e2ee/sealForChat', () => ({ sealTextForChat: (a: any) => mockSeal(a) }));
let mockEncrypt = true;
jest.mock('../src/services/chatPrefs', () => ({ shouldEncryptOutgoingMessages: () => mockEncrypt }));
const mockGroupInfo = jest.fn();
jest.mock('../src/services/groupService', () => ({ fetchGroupInfo: (...a: any[]) => mockGroupInfo(...a) }));
const mockWriteMembers = jest.fn();
jest.mock('../src/services/e2ee/groupMemberCache', () => ({
  readCachedGroupMembers: () => null,
  sameMembers: () => false,
  writeCachedGroupMembers: (...a: any[]) => mockWriteMembers(...a),
}));
const mockObserved = jest.fn();
jest.mock('../src/services/e2ee/groupRekey', () => ({
  handleGroupMembersObserved: (...a: any[]) => mockObserved(...a),
}));
const mockCache = jest.fn();
jest.mock('../src/services/e2ee/sessionStore', () => ({ cachePlaintext: (...a: any[]) => mockCache(...a) }));

import { forwardContent, forwardToChat } from '../src/services/forwardMessage';

const URL_ = 'https://cdn.hopenity.com/a.jpg';
const go = (chat: any, content = 'secret') =>
  forwardToChat({ chat, content, token: 'tok', localUserId: '10', pageId: null });

beforeEach(() => {
  jest.clearAllMocks();
  mockEncrypt = true;
  mockSeal.mockImplementation(async (a: any) => `SEALED(${a.chatId}:${a.plain})`);
  mockSend.mockResolvedValue({ message: { id: 99 } });
  mockGroupInfo.mockResolvedValue({ members: [{ userId: '10' }, { userId: '20' }] });
});

test.each([
  ['v1 DM', { id: '5', isV1Chat: true, peerUserId: '20' }, false],
  ['v2 DM', { id: '5', isV1Chat: false, peerUserId: '20' }, true],
  ['v2 group', { id: '5', isGroup: true, isV1Chat: false }, true],
])('%s: only the sealed wire reaches the server', async (_name, chat, useV2) => {
  await expect(go(chat)).resolves.toBe(true);
  expect(mockSeal).toHaveBeenCalledWith(
    expect.objectContaining({ chatId: '5', isGroup: !!(chat as any).isGroup, localUserId: '10', plain: 'secret' }),
  );
  const call = mockSend.mock.calls[0];
  expect(call[1]).toBe('SEALED(5:secret)');
  expect(call[4]).toBe(useV2);
  expect(call[7]).toBe(mockSeal.mock.calls[0][0].ownId);
  expect(mockCache).toHaveBeenCalledWith('99', 'secret');
});

test('a group learns its roster before sealing', async () => {
  await go({ id: '7', isGroup: true });
  expect(mockWriteMembers).toHaveBeenCalledWith('7', ['10', '20']);
  expect(mockObserved).toHaveBeenCalledWith('7', ['10', '20']);
  expect(mockObserved.mock.invocationCallOrder[0]).toBeLessThan(mockSeal.mock.invocationCallOrder[0]!);
});

test('a chat that cannot be sealed gets nothing', async () => {
  mockSeal.mockResolvedValue(null);
  await expect(go({ id: '5', peerUserId: '20' })).resolves.toBe(false);
  expect(mockSend).not.toHaveBeenCalled();
});

test('a refused send is reported as not sent', async () => {
  mockSend.mockResolvedValue({ message: null });
  await expect(go({ id: '5', peerUserId: '20' })).resolves.toBe(false);
});

test('media and documents forward their address, sealed, without uploading', async () => {
  const photo: any = { text: '', media: { type: 'image', url: URL_ } };
  const doc: any = { text: 'label', kind: 'file', kindMeta: { wire: `${URL_}#hcfile=1&n=a.pdf` } };
  expect(forwardContent(photo)).toBe(URL_);
  expect(forwardContent(doc)).toBe(`${URL_}#hcfile=1&n=a.pdf`);
  expect(forwardContent({ text: '', media: { type: 'voice', localUri: 'file:///x.m4a' } } as any)).toBe('');
  expect(forwardContent({ text: 'label', kind: 'file', kindMeta: {} } as any)).toBe('');
  await go({ id: '5', peerUserId: '20' }, forwardContent(photo));
  expect(mockSend.mock.calls[0][1]).toBe(`SEALED(5:${URL_})`);
});

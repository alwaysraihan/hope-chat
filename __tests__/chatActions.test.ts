/** Chat list long press: a change the server refused goes back to how it was. */
import React from 'react';
import { act, create } from 'react-test-renderer';

let mockRows: any[] = [];
const mockSet = jest.fn((next: any) => { mockRows = typeof next === 'function' ? next(mockRows) : next; });
jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: jest.fn() } }));
jest.mock('../src/context/ChatsContext', () => ({ useChats: () => ({ conversations: mockRows, setConversations: mockSet }) }));
jest.mock('../src/hooks/redux', () => ({ useAppSelector: (s: any) => s() }));
jest.mock('../src/redux/features/auth/authSlice', () => ({ selectAuthToken: () => 'token', selectHopenityProfile: () => ({ userId: 'u1' }) }));
jest.mock('../src/services/userSettingsService', () => ({ patchConversationArchive: jest.fn(), patchConversationMute: jest.fn(), patchConversationPin: jest.fn() }));
jest.mock('../src/services/chatService', () => ({ deleteConversationForMe: jest.fn(), markHopenityChatRead: jest.fn() }));
jest.mock('../src/services/groupService', () => ({ leaveGroup: jest.fn() }));
jest.mock('../src/services/chatPrefs', () => ({ setMutedConversation: jest.fn(), setPinnedConversation: jest.fn() }));
jest.mock('../src/services/openChat', () => ({ CHAT_READ_LOCALLY_EVENT: 'read' }));
jest.mock('../src/services/offlineCache', () => ({
  addArchivedConversation: jest.fn(), addHiddenConversation: jest.fn(), clearThreadMessagesCache: jest.fn(),
  removeArchivedConversation: jest.fn(), removeHiddenConversation: jest.fn(), writeChatDirectoryCache: jest.fn(),
}));

import { useChatActions } from '../src/components/home/useChatActions';

const settings = jest.requireMock('../src/services/userSettingsService');
const chat = jest.requireMock('../src/services/chatService');
const cache = jest.requireMock('../src/services/offlineCache');
const groups = jest.requireMock('../src/services/groupService');

async function actions(): Promise<ReturnType<typeof useChatActions>> {
  let got: any;
  const Probe = () => { got = useChatActions(); return null; };
  await act(async () => { create(React.createElement(Probe)); });
  return got;
}
const ids = () => mockRows.map(r => r.id);

beforeEach(() => {
  jest.clearAllMocks();
  mockRows = [{ id: '1', sortAt: 30 }, { id: '2', sortAt: 20, isV1Chat: true }, { id: '3', sortAt: 10, isGroup: true }];
});

test('delete takes the chat out and clears its messages, for this person only', async () => {
  chat.deleteConversationForMe.mockResolvedValue(true);
  expect(await (await actions()).remove(mockRows[1])).toBe(true);
  expect(ids()).toEqual(['1', '3']);
  expect(chat.deleteConversationForMe).toHaveBeenCalledWith('2', 'token', false);
  expect(cache.clearThreadMessagesCache).toHaveBeenCalledWith('2');
});

test('a delete that failed puts the chat back in its place with its messages', async () => {
  chat.deleteConversationForMe.mockResolvedValue(false);
  expect(await (await actions()).remove(mockRows[1])).toBe(false);
  expect(ids()).toEqual(['1', '2', '3']);
  expect(cache.removeHiddenConversation).toHaveBeenCalledWith('2');
  expect(cache.clearThreadMessagesCache).not.toHaveBeenCalled();
});

test('archive without internet comes back too', async () => {
  settings.patchConversationArchive.mockRejectedValue(new Error('offline'));
  expect(await (await actions()).archive(mockRows[0])).toBe(false);
  expect(ids()).toEqual(['1', '2', '3']);
  expect(cache.removeArchivedConversation).toHaveBeenCalledWith('1');
});

test('mute and pin go back when refused', async () => {
  settings.patchConversationMute.mockResolvedValue(false);
  settings.patchConversationPin.mockResolvedValue(false);
  const a = await actions();
  await a.mute(mockRows[2], true);
  await a.pin(mockRows[2], true);
  expect(mockRows.find(r => r.id === '3')).toMatchObject({ isMuted: false, pinned: false });
});

test('a group stays in the list until leaving worked', async () => {
  groups.leaveGroup.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const a = await actions();
  await a.leave(mockRows[2]);
  expect(ids()).toContain('3');
  await a.leave({ id: '3', isGroup: true });
  expect(ids()).not.toContain('3');
});

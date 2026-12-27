const mockHandlers: Record<string, (d?: unknown) => void> = {};
const mockEmit = jest.fn();
jest.mock('socket.io-client', () => ({ io: () => ({ connected: true, on: (n: string, f: (d?: unknown) => void) => { mockHandlers[n] = f; }, emit: mockEmit, connect: jest.fn(), disconnect: jest.fn(), removeAllListeners: jest.fn() }) }));
jest.mock('../src/config/env', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../src/services/e2ee/groupRekey', () => ({ handleGroupRekeyEvent: jest.fn() }));
jest.mock('../src/services/e2ee/groupSenderKeys', () => ({ onGroupMembershipChanged: jest.fn(), syncSenderKeys: jest.fn() }));

import { callSocket } from '../src/services/callSocket';

const sent = (name: string) => mockEmit.mock.calls.filter(c => c[0] === name).map(c => c[1]);
beforeEach(() => { jest.useFakeTimers(); mockEmit.mockClear(); callSocket.connect('token', 'me'); });
afterEach(() => { callSocket.disconnect(); jest.useRealTimers(); });

it('confirms the newest of several messages once, and never my own', () => {
  mockHandlers.new_message!({ id: 5, chatId: 7, senderId: 'peer' });
  mockHandlers.new_message!({ id: 6, chatId: 7, senderId: 'peer' });
  mockHandlers.new_message!({ id: 6, chatId: 7, senderId: 'peer' });
  mockHandlers.new_message!({ id: 8, chatId: 9, senderId: 'me' });
  jest.advanceTimersByTime(300);
  expect(sent('message_received')).toEqual([{ chatId: 7, messageId: 6 }]);
});

it('says it has caught up on every connection', () => {
  mockHandlers.connect!();
  mockHandlers.connect!();
  expect(mockEmit.mock.calls.filter(c => c[0] === 'messages_caught_up')).toHaveLength(2);
});

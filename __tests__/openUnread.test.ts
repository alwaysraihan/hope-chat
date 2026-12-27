/** Unread chats nobody opened are read into the backup, oldest first, and nothing is fetched twice. */
const mockSaved = new Map<string, string>();
const mockEmit = jest.fn();
const mockFetch = jest.fn();
const mockOrder: number[] = [];
jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: (...a: unknown[]) => mockEmit(...a) } }));
jest.mock('../src/services/chatService', () => ({ fetchHopenityChatMessages: (...a: unknown[]) => mockFetch(...a) }));
jest.mock('../src/services/e2ee/archive', () => ({ HISTORY_RESTORED_EVENT: 'restored' }));
jest.mock('../src/services/e2ee/secureMessaging', () => ({ isV2Envelope: (s: string) => s.startsWith('HC2:') }));
jest.mock('../src/services/e2ee/senderKey', () => ({ isSenderKeyEnvelope: (s: string) => s.startsWith('HCG2:') }));
jest.mock('../src/services/e2ee/sessionStore', () => ({ readPlaintext: (id: string, chat: string) => mockSaved.get(`${chat}/${id}`) ?? null }));
jest.mock('../src/services/search/history', () => ({
  chatKeys: () => ({}),
  decodeHistoryRow: (r: { id: number }, c: { chatId: string }) => { mockOrder.push(r.id); mockSaved.set(`${c.chatId}/${r.id}`, 'x'); },
}));
import { openUnread } from '../src/services/e2ee/openUnread';

const server = (count: number) => async (_c: string, _t: string, p: { limit: number; before?: number }) => {
  const top = p.before ? Number(p.before) - 1 : count;
  const messages = Array.from({ length: Math.min(p.limit, top) }, (_, i) => ({ id: top - i, content: 'HC2:x' }));
  return { messages, pagination: { hasMore: top > p.limit, nextBefore: top - p.limit + 1 } };
};
beforeEach(() => { mockSaved.clear(); mockOrder.length = 0; mockEmit.mockClear(); mockFetch.mockReset(); });

it('reads every unread message once, oldest first', async () => {
  mockFetch.mockImplementation(server(250));
  const chat = { id: '7', isV1Chat: true, unreadCount: 250, sortAt: 1 };
  await openUnread('t', 'ana', [chat, { id: '8', unreadCount: 1, sortAt: 1 }, { id: '9', unreadCount: 0 }]);
  expect(mockOrder).toEqual(Array.from({ length: 250 }, (_, i) => i + 1));
  expect(mockFetch).toHaveBeenCalledTimes(3);
  expect(mockEmit).toHaveBeenCalledTimes(1);
  await openUnread('t', 'ana', [chat]);
  expect(mockFetch).toHaveBeenCalledTimes(3);
});
it('tries again after a lost connection', async () => {
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  const chat = { id: '10', unreadCount: 2, sortAt: 1 };
  await openUnread('t', 'ana', [chat]);
  expect(mockEmit).not.toHaveBeenCalled();
  mockFetch.mockImplementation(server(2));
  await openUnread('t', 'ana', [chat]);
  expect(mockOrder).toEqual([1, 2]);
});

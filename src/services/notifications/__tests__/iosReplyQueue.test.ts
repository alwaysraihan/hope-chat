/* eslint-disable @typescript-eslint/no-explicit-any */
const mockFiles = new Map<string, { content: string; mtime: Date }>();
jest.mock('react-native-fs', () => ({
  pathForGroup: async () => '/grp',
  exists: async (p: string) => p === '/grp/hopechat-reply-queue' || mockFiles.has(p),
  readDir: async () =>
    [...mockFiles.entries()].map(([path, f]) => ({
      path,
      name: path.split('/').pop(),
      isFile: () => true,
      mtime: f.mtime,
    })),
  moveFile: async (from: string, to: string) => {
    const f = mockFiles.get(from);
    if (!f) throw new Error('gone');
    mockFiles.delete(from);
    mockFiles.set(to, f);
  },
  touch: async () => undefined,
  readFile: async (p: string) => mockFiles.get(p)!.content,
  unlink: async (p: string) => void mockFiles.delete(p),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: { addEventListener: jest.fn() },
  Settings: { watchKeys: jest.fn() },
}));
const mockCancel = jest.fn();
jest.mock('@notifee/react-native', () => ({ __esModule: true, default: { cancelNotification: (id: string) => mockCancel(id) } }));
jest.mock('../notificationShared', () => ({ NSE_APP_GROUP: 'group.x' }));
const mockSend = jest.fn();
const mockRead = jest.fn();
jest.mock('../notificationReply', () => ({
  REPLY_ACTION_ID: 'hc_reply',
  MARK_READ_ACTION_ID: 'hc_read',
  sendNotificationReply: (...a: any[]) => mockSend(...a),
  markNotificationChatRead: (...a: any[]) => mockRead(...a),
  replyFailureText: () => 'Not sent: refused',
}));
const mockClear = jest.fn();
const mockFail = jest.fn();
jest.mock('../messageNotification', () => ({
  clearChatNotification: (...a: any[]) => mockClear(...a),
  showReplyFailure: (...a: any[]) => mockFail(...a),
}));

import { drainIosReplyQueue } from '../iosReplyQueue';

const put = (id: string, action = 'hc_reply', text = 'hi', age = 0) =>
  mockFiles.set(`/grp/hopechat-reply-queue/${id}.json`, {
    content: JSON.stringify({ v: 1, id, action, text, data: { chatId: '55', type: 'MESSAGE' }, at: 1 }),
    mtime: new Date(Date.now() - age),
  });

beforeEach(() => {
  mockFiles.clear();
  mockSend.mockReset();
  mockRead.mockReset().mockResolvedValue(true);
  mockCancel.mockReset();
  mockClear.mockReset();
  mockFail.mockReset();
});

it('sends once with a stable client id, then deletes the file and withdraws the notice', async () => {
  put('a1');
  mockSend.mockResolvedValue({ ok: true });
  await Promise.all([drainIosReplyQueue(), drainIosReplyQueue()]); // concurrent drains share one run
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockSend.mock.calls[0][2]).toEqual({ clientId: 'nr_a1' });
  expect(mockFiles.size).toBe(0);
  expect(mockCancel).toHaveBeenCalledWith('hc_reply_pending_55');
});

it('a network failure keeps the reply queued and says it is not sent yet', async () => {
  put('a2');
  mockSend.mockResolvedValue({ ok: false, reason: 'network' });
  await drainIosReplyQueue();
  expect([...mockFiles.keys()]).toEqual(['/grp/hopechat-reply-queue/a2.json']);
  expect(mockFail).toHaveBeenCalledWith(expect.anything(), expect.stringMatching(/^Not sent yet/));
  mockSend.mockResolvedValue({ ok: true });
  await drainIosReplyQueue();
  expect(mockFiles.size).toBe(0);
  expect(mockSend.mock.calls.every(c => c[2].clientId === 'nr_a2')).toBe(true);
});

it('a refusal is final: file removed, failure shown', async () => {
  put('a3');
  mockSend.mockResolvedValue({ ok: false, reason: 'refused' });
  await drainIosReplyQueue();
  expect(mockFiles.size).toBe(0);
  expect(mockFail).toHaveBeenCalledWith(expect.anything(), 'Not sent: refused');
});

it('a fresh claim by someone else is left alone; a stale one is retried', async () => {
  mockFiles.set('/grp/hopechat-reply-queue/b1.sending', {
    content: JSON.stringify({ v: 1, id: 'b1', action: 'hc_reply', text: 'x', data: { chatId: '55' }, at: 1 }),
    mtime: new Date(),
  });
  await drainIosReplyQueue();
  expect(mockSend).not.toHaveBeenCalled();
  mockFiles.get('/grp/hopechat-reply-queue/b1.sending')!.mtime = new Date(Date.now() - 10 * 60_000);
  mockSend.mockResolvedValue({ ok: true });
  await drainIosReplyQueue();
  expect(mockSend).toHaveBeenCalledWith(expect.anything(), 'x', { clientId: 'nr_b1' });
  expect(mockFiles.size).toBe(0);
});

it('mark as read marks the chat and clears its notification', async () => {
  put('r1', 'hc_read', '');
  await drainIosReplyQueue();
  expect(mockRead).toHaveBeenCalled();
  expect(mockClear).toHaveBeenCalledWith('55');
  expect(mockFiles.size).toBe(0);
});

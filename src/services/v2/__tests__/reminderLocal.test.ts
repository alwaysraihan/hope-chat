/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('../../../config/env', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../../../redux/store', () => ({ store: { getState: () => ({ auth: { token: 'tok' } }) } }));
jest.mock('../mockFlag', () => ({ V2_MOCKS_ENABLED: false }));
jest.mock('react-native-mmkv', () => {
  const m = new Map<string, string>();
  return { createMMKV: () => ({ getString: (k: string) => m.get(k), set: (k: string, v: string) => { m.set(k, v); } }) };
});
const mockScheduled = new Set<string>();
jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn(async () => 'c'),
    createTriggerNotification: jest.fn(async (n: any) => { mockScheduled.add(n.id); }),
    cancelTriggerNotification: jest.fn(async (id: string) => { mockScheduled.delete(id); }),
  },
  AndroidImportance: { HIGH: 4 },
  TriggerType: { TIMESTAMP: 0 },
}));
const fetchMock = jest.fn();
(globalThis as any).fetch = fetchMock;
const reply = (status: number, responseObject: any = null) => fetchMock.mockResolvedValueOnce({
  ok: status >= 200 && status < 300, status, json: async () => ({ responseObject, message: 'm' }),
});
const tick = () => new Promise(r => setTimeout(r, 0));

import { addReminder } from '../interactive';

beforeEach(() => { fetchMock.mockReset(); mockScheduled.clear(); });

it('keeps the phone alarm when the server refuses the reminder (older DMs)', async () => {
  reply(404, null);
  const r = addReminder({ chatId: '46009', chatName: 'A', messageId: '5', preview: 'p', remindAt: Date.now() + 60_000 });
  await tick(); await tick();
  expect(mockScheduled.has(`reminder-${r.id}`)).toBe(true);
});

it('drops the phone alarm once the server will push the reminder', async () => {
  reply(201, { id: 77 });
  const r = addReminder({ chatId: '1', chatName: 'B', messageId: '6', preview: 'p', remindAt: Date.now() + 60_000 });
  for (let i = 0; i < 10; i++) await tick();
  expect(mockScheduled.has(`reminder-${r.id}`)).toBe(false);
});

/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('../../../config/env', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../../../redux/store', () => ({ store: { getState: () => ({ auth: { token: 'tok' } }) } }));
let mocks = false;
jest.mock('../mockFlag', () => ({ get V2_MOCKS_ENABLED() { return mocks; } }));

const fetchMock = jest.fn();
(globalThis as any).fetch = fetchMock;
const reply = (status: number, message = 'm', responseObject: any = null) => fetchMock.mockResolvedValueOnce({
  ok: status < 300, status, json: async () => ({ responseObject, message }),
});

import { fetchPins, pinFailureCopy, pinMessage, unpinAll, unpinMessage } from '../pinnedMessages';

const msg = { messageId: '9', text: 't', senderName: 's' };
const opts = { scope: 'EVERYONE' as const, duration: '7d' as const };
beforeEach(() => { fetchMock.mockReset(); mocks = false; });

it('v1 chats send ?scope=v1 on every pin route; v2 chats send none', async () => {
  for (let i = 0; i < 5; i++) reply(200, 'ok', []);
  await fetchPins('3', undefined, true);
  await pinMessage('3', msg, { ...opts, v1: true });
  await unpinMessage('3', '9', true);
  await unpinAll('3', true);
  await fetchPins('3');
  expect(fetchMock.mock.calls.map(c => c[0].replace('https://api.test/api/v2/chats/3', ''))).toEqual([
    '/pins?scope=v1', '/messages/9/pin?scope=v1', '/messages/9/pin?scope=v1', '/pins?scope=v1', '/pins',
  ]);
  expect(JSON.parse(fetchMock.mock.calls[1][1].body).scope).toBe('EVERYONE');
});

it('each refusal gets its own reason', async () => {
  const reason = async () => ((await pinMessage('3', msg, opts)) as any).reason;
  reply(404, 'Chat not found'); expect(await reason()).toBe('not_found');
  reply(404, ''); expect(await reason()).toBe('unavailable');
  reply(403, 'This conversation is blocked'); expect(await reason()).toBe('blocked');
  reply(400, 'This message was deleted'); expect(await reason()).toBe('deleted');
  reply(500); expect(await reason()).toBe('failed');
  fetchMock.mockRejectedValueOnce(new Error('net')); expect(await reason()).toBe('offline');
  expect(pinFailureCopy('offline')).toMatch(/connection/);
});

it('dev sample data never hides a real "not found"', async () => {
  mocks = true;
  reply(404, 'Message not found');
  expect(await pinMessage('3', msg, opts)).toEqual({ ok: false, reason: 'not_found' });
});

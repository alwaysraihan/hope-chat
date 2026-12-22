/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('../../../config/env', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../../../redux/store', () => ({ store: { getState: () => ({ auth: { token: 'tok' } }) } }));
let mocks = false;
jest.mock('../mockFlag', () => ({ get V2_MOCKS_ENABLED() { return mocks; } }));
jest.mock('react-native-mmkv', () => {
  const m = new Map<string, string>();
  return { createMMKV: () => ({ getString: (k: string) => m.get(k), set: (k: string, v: string) => { m.set(k, v); } }) };
});
const fetchMock = jest.fn();
(globalThis as any).fetch = fetchMock;
const reply = (status: number, responseObject: any = null) => fetchMock.mockResolvedValueOnce({
  ok: status >= 200 && status < 300, status, json: async () => ({ responseObject, message: 'm' }),
});
const lastUrl = () => fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0] as string;
const lastInit = () => fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1] as any;
beforeEach(() => { fetchMock.mockReset(); mocks = false; });

import { closePoll, createPoll, getMentions, getPoll, listReminders, listSaved, mapMention, mapPoll, pollFailure, pollsAvailable, addReminder, saveMessage, startLiveShare, stopLiveShare, syncSaved, unsaveMessage, votePoll } from '../interactive';

const draft = { question: 'Q', options: ['a', 'b'], multiple: false, anonymous: true, closesAt: null };
const tick = () => new Promise(r => setTimeout(r, 0));

it('polls: create, vote, close map to the guide shapes and error reasons', async () => {
  reply(200, { pollId: 3, messageId: 9 });
  expect(await createPoll('c1', draft)).toEqual({ ok: true, pollId: '3', messageId: '9' });
  expect(lastUrl()).toBe('https://api.test/api/v2/chats/c1/polls');
  reply(200, {}); await votePoll('c1', '3', ['1', '2']);
  expect(lastInit().method).toBe('PUT'); expect(JSON.parse(lastInit().body)).toEqual({ optionIds: ['1', '2'] });
  reply(409, { code: 'POLL_CLOSED' }); expect(await closePoll('c1', '3')).toMatchObject({ ok: false, reason: 'closed' });
  expect(pollFailure({ status: 403, unavailable: false, errorBody: null, message: 'no' })).toMatchObject({ reason: 'forbidden' });
});
it('polls: a missing endpoint is unavailable in release and switches the composer note on', async () => {
  reply(404);
  expect(await createPoll('c1', draft)).toEqual({ ok: false, reason: 'unavailable' });
  expect(pollsAvailable()).toBe(false);
});
it('poll payload becomes PollData; anonymous voters stay hidden', async () => {
  const p = mapPoll({ id: 3, multiple: true, closesAt: null, options: [{ id: 1, votes: 4 }, { id: 2, count: 1, text: 'b' }], myVotes: [1] }, { '1': 'a' });
  expect(p).toMatchObject({ id: '3', multiple: true, myVotes: ['1'], options: [{ id: '1', text: 'a', votes: 4 }, { id: '2', text: 'b', votes: 1 }] });
  reply(200, { id: 3, options: [] }); expect((await getPoll('c1', '3'))?.id).toBe('3');
});
it('mentions come from the chat endpoint; no cross-chat list in release', async () => {
  expect(mapMention({ messageId: 8, senderName: 'Rafi', createdAt: '2026-01-01T00:00:00Z' }, 'c1')).toMatchObject({ id: '8', sender: 'Rafi', text: 'Rafi mentioned you', chatId: 'c1' });
  reply(200, [{ messageId: 8, senderName: 'Rafi' }]);
  expect(await getMentions('c1')).toHaveLength(1);
  expect(lastUrl()).toBe('https://api.test/api/v2/chats/c1/mentions');
  expect(await getMentions()).toEqual([]);
});
it('saved and reminders keep text on the phone and mirror only references', async () => {
  reply(200, {}); saveMessage({ chatId: 'c1', chatName: 'C', messageId: 'm1', sender: 's', text: 'secret', kind: 'text' });
  await tick();
  expect(lastUrl()).toBe('https://api.test/api/v2/me/saved/c1/m1'); expect(lastInit().body).toBeUndefined();
  expect(listSaved()[0].text).toBe('secret');
  reply(200, {}); unsaveMessage('c1', 'm1'); await tick();
  expect(lastInit().method).toBe('DELETE');
  reply(200, [{ chatId: 'c2', messageId: 'm2', createdAt: '2026-01-01T00:00:00Z' }]);
  expect(await syncSaved()).toBe(true);
  expect(listSaved().map(s => s.id)).toEqual(['c2:m2']);
  reply(200, { id: 77 });
  addReminder({ chatId: 'c1', chatName: 'C', messageId: 'm1', preview: 'secret', remindAt: Date.now() + 1000 });
  await tick();
  expect(Object.keys(JSON.parse(lastInit().body)).sort()).toEqual(['chatId', 'messageId', 'remindAt']);
  expect(listReminders()).toHaveLength(1);
});
it('live location share calls', async () => {
  reply(200, { id: 5, expiresAt: '2026-01-01T01:00:00Z' });
  expect(await startLiveShare('c1', '1h')).toMatchObject({ ok: true, shareId: '5' });
  expect(JSON.parse(lastInit().body)).toEqual({ duration: '1h' });
  reply(201, { share: { id: '9', expiresAt: '2026-01-01T01:00:00Z' }, message: { id: 41 } });
  expect(await startLiveShare('c1', '15m', { content: 'HC1:x' })).toMatchObject({ ok: true, shareId: '9', messageId: '41' });
  reply(200, {}); expect(await stopLiveShare('c1', '5')).toBe(true);
  expect(lastInit().method).toBe('DELETE');
  reply(404); expect(await startLiveShare('c1', '15m')).toEqual({ ok: false, reason: 'unavailable' });
});

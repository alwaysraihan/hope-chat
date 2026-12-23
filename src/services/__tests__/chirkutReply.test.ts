/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('../../config/env', () => ({ API_BASE_URL: 'https://api.test' }));

import { replyToChirkut } from '../chirkutService';
import { isLowEndDevice } from '../../components/chirkut/useLightMotion';

const reply = (status: number, body: any) => {
  (globalThis as any).fetch = jest.fn().mockResolvedValue({ status, ok: status >= 200 && status < 300, json: async () => body });
  return replyToChirkut('tok', 7, { body: 'hi', anonymous: true });
};

describe('replyToChirkut', () => {
  it('201 is a success and sends the right request', async () => {
    const r = await reply(201, { success: true, responseObject: { sent: true, anonymous: false } });
    expect(r).toEqual({ ok: true, anonymous: false });
    const [url, init] = (globalThis as any).fetch.mock.calls[0];
    expect(url).toBe('https://api.test/api/v1/chirkut/7/reply');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual({ body: 'hi', anonymous: true });
  });
  it('404 -> unavailable, never a fake success', async () => {
    expect(await reply(404, null)).toMatchObject({ ok: false, reason: 'unavailable' });
  });
  it('429 -> limit', async () => {
    expect(await reply(429, { message: 'slow down' })).toEqual({ ok: false, reason: 'limit', message: 'slow down' });
  });
  it('400 NO_REPLY / WORDS', async () => {
    expect(await reply(400, { message: 'x', responseObject: { reason: 'NO_REPLY' } })).toMatchObject({ reason: 'no_reply' });
    expect(await reply(400, { reason: 'WORDS' })).toMatchObject({ reason: 'words' });
  });
  it('other failures and network errors -> error', async () => {
    expect(await reply(500, {})).toMatchObject({ ok: false, reason: 'error' });
    (globalThis as any).fetch = jest.fn().mockRejectedValue(new Error('offline'));
    expect(await replyToChirkut('tok', 1, { body: 'a', anonymous: true })).toMatchObject({ ok: false, reason: 'error' });
  });
});

describe('isLowEndDevice', () => {
  it('only older Android', () => {
    expect(isLowEndDevice('android', 28)).toBe(true);
    expect(isLowEndDevice('android', 34)).toBe(false);
    expect(isLowEndDevice('ios', '17.0')).toBe(false);
  });
});

describe('sent Chithi', () => {
  const { fetchSentChirkut, sentTo } = require('../chirkutService');
  const answer = (status: number, body: any) => {
    (globalThis as any).fetch = jest.fn().mockResolvedValue({ status, ok: status < 300, json: async () => body });
    return fetchSentChirkut('tok', 5);
  };
  it('reads a page, and tells an older server from a failure', async () => {
    expect(await answer(200, { responseObject: { items: [{ id: 1 }], nextCursor: 1 } })).toEqual({ ok: true, items: [{ id: 1 }], nextCursor: 1 });
    expect((globalThis as any).fetch.mock.calls[0][0]).toContain('/sent?limit=20&cursor=5');
    expect(await answer(404, {})).toEqual({ ok: false, unavailable: true });
    expect(await answer(500, {})).toEqual({ ok: false, unavailable: false });
  });
  it('never guesses who an anonymous Chithi came from', () => {
    expect(sentTo({ to: { name: 'Karim' }, replyTo: null }, 'en')).toBe('To Karim');
    expect(sentTo({ to: null, replyTo: { id: 1, excerpt: '' } }, 'en')).toBe('Reply to Someone');
  });
});

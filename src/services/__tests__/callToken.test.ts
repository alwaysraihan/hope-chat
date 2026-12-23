import { fetchCallToken } from '../mintLivekitToken';

const reply = (status: number, body: unknown = {}) =>
  ((globalThis as any).fetch = jest.fn(async () => ({ ok: status < 300, status, json: async () => body })));

it('asks our backend as the signed-in person, without claiming an identity', async () => {
  const f = reply(200, { responseObject: { url: 'wss://x', token: 'jwt', ttlSeconds: 3600 } });
  expect(await fetchCallToken('a-room-b', 'tok')).toEqual({ url: 'wss://x', token: 'jwt', ttlSeconds: 3600, room: 'a-room-b' });
  const [url, init] = (f.mock.calls as any)[0];
  expect(url).toMatch(/\/api\/v2\/calls\/token$/);
  expect(init.headers.Authorization).toBe('Bearer tok');
  expect(JSON.parse(init.body)).toEqual({ room: 'a-room-b' });
});
it('a refusal is final', async () => {
  reply(403);
  await expect(fetchCallToken('a-room-b', 'tok')).rejects.toThrow('not_in_call');
});
it('an older backend, a server error or no network falls back to the old service', async () => {
  for (const s of [401, 404, 500]) { reply(s); expect(await fetchCallToken('r', 't')).toBeNull(); }
  (globalThis as any).fetch = jest.fn(async () => { throw new TypeError('offline'); });
  expect(await fetchCallToken('r', 't')).toBeNull();
});

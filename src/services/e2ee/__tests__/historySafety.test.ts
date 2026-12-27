/** Nobody loses or mixes up chats: two people on one phone, two set-ups, two chats with the same message number, timers. */

export {};
type Row = { partId: string; blob: string; at: number };
const mockServer = { parts: [] as Row[], vault: null as any, online: true, clock: 1, puts: 0 };
const mockCloud = new Map<string, string>();
let mockPhone = { disk: new Map<string, Map<string, string>>(), os: 'ios', cloud: mockCloud };
const mockEvents = jest.fn();
jest.mock('react-native', () => ({
  Platform: { get OS() { return mockPhone.os; } },
  DeviceEventEmitter: { emit: (...a: unknown[]) => mockEvents(...a) },
  NativeModules: { HopeChatSecure: {
    storeKey: () => 'k'.repeat(32),
    syncedKey: (a: string, v: string) => { if (v && !mockPhone.cloud.has(a)) mockPhone.cloud.set(a, v); return mockPhone.cloud.get(a) ?? ''; },
    stretch: async (s: string, salt: string) => btoa(String.fromCharCode(...require('@noble/hashes/pbkdf2.js').pbkdf2(require('@noble/hashes/sha2.js').sha256, s, salt, { c: 10, dkLen: 32 }))),
  } },
}));
jest.mock('react-native-mmkv', () => ({
  createMMKV: ({ id }: { id: string }) => {
    const disk = mockPhone.disk;
    const m = () => { if (!disk.has(id)) disk.set(id, new Map()); return disk.get(id)!; };
    return { getString: (k: string) => m().get(k), getBoolean: () => undefined, set: (k: string, v: string) => void m().set(k, v), remove: (k: string) => m().delete(k), getAllKeys: () => [...m().keys()], clearAll: () => m().clear(), trim: () => undefined };
  },
}));
let mockNow = 0;
const reply = (status: number, responseObject: unknown = null) => ({ headers: { get: () => (mockNow ? new Date(mockNow).toUTCString() : null) }, ok: status === 200, status, json: async () => ({ responseObject }) });
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  if (!mockServer.online) throw new Error('offline');
  if (url.endsWith('/vault')) {
    if (init.method === 'PUT') {
      const next = JSON.parse(init.body);
      const id = (v: any) => JSON.parse(v.kdfParams).keyId;
      if (mockServer.vault && id(mockServer.vault) !== id(next)) return reply(409);
      mockServer.vault = next;
      return reply(200);
    }
    return mockServer.vault ? reply(200, mockServer.vault) : reply(404);
  }
  if (init.method === 'PUT') {
    const partId = url.split('/').pop()!;
    if (init.body.length > 300_000) return reply(413);
    mockServer.puts++;
    mockServer.parts = [...mockServer.parts.filter(p => p.partId !== partId), { partId, blob: JSON.parse(init.body).blob, at: mockServer.clock++ }];
    return reply(200);
  }
  const since = Number(decodeURIComponent(url.split('since=')[1] ?? '').split('_')[0] || 0);
  const parts = mockServer.parts.filter(p => p.at > since).slice(0, 20);
  return reply(200, { parts, cursor: parts.length ? `${parts.at(-1)!.at}_x` : null, more: parts.length === 20 });
};

type Phone = { h: typeof import('../archive'); s: typeof import('../sessionStore'); v: typeof import('../masterKey'); d: typeof import('../../disappearing'); use(): void };
function phone(os: 'ios' | 'android' = 'ios', cloud = mockCloud): Phone {
  const me = { disk: new Map(), os, cloud };
  mockPhone = me;
  let out!: Phone;
  jest.isolateModules(() => { out = { h: require('../archive'), s: require('../sessionStore'), v: require('../masterKey'), d: require('../../disappearing'), use: () => { mockPhone = me; } }; });
  return out;
}
const start = async (p: Phone) => { p.use(); await p.h.startHistory('t', 'ana'); await p.h.syncNow(); };
const setPhrase = async (p: Phone, phrase: string) => {
  p.use();
  const key = p.h.keyToProtect();
  const c = await p.v.createVault(key, p.h.keyIdOf(key), phrase);
  await p.v.putVault('t', c.vault);
  await p.h.useHistoryKey(key);
  await p.h.syncNow();
  return c.recoveryCode;
};
beforeEach(() => { mockServer.parts = []; mockServer.vault = null; mockServer.online = true; mockServer.puts = 0; mockCloud.clear(); mockNow = 0; mockEvents.mockClear(); });

const PASS = 'three little words';
const unlock = async (p: Phone) => { p.use(); await p.h.useHistoryKey((await p.v.openVault((await p.v.fetchVault('t'))!, PASS))!); await p.h.syncNow(); };
const fresh = (os: 'ios' | 'android' = 'android') => phone(os, new Map());
const newPhone = async () => { const p = fresh(); await start(p); await unlock(p); return p; };

it('two chats with the same message number keep their own texts, also on a new phone', async () => {
  const a = fresh(); await start(a); await setPhrase(a, PASS);
  a.s.cachePlaintext('25200', 'old chat', { chat: '7' });
  a.s.cachePlaintext('25200', 'new chat', { chat: '9' });
  a.s.cachePlaintext('25200:remote', 'link', { chat: '9' });
  const check = (p: Phone) => {
    p.use();
    expect([p.s.readPlaintext('25200', '7'), p.s.readPlaintext('25200', '9'), p.s.readPlaintext('25200', '11')]).toEqual(['old chat', 'new chat', null]);
    expect([p.s.readPlaintext('25200:remote', '9'), p.s.readPlaintext('25200:remote', '7')]).toEqual(['link', null]);
  };
  check(a);
  await a.h.syncNow();
  const b = await newPhone(); check(b);
  await start(b); check(b);
});
it('texts saved by an earlier version stay readable, and older versions still find every message under its id', async () => {
  const a = fresh(); a.use(); a.s.cachePlaintext('1', 'from before');
  expect(a.s.readPlaintext('1', '7')).toBe('from before');
  expect(a.s.isUnproven('1', '7')).toBe(true);
  a.s.claimPlaintext('1', '7');
  expect([a.s.isUnproven('1', '7'), a.s.readPlaintext('1', '8')]).toEqual([false, null]);
  await start(a); await setPhrase(a, PASS); a.s.cachePlaintext('2', 'two', { chat: '7' }); await a.h.syncNow();
  const piece = a.h.openPiece(a.h.historyKey()!, mockServer.parts[0]!.partId, mockServer.parts[0]!.blob)!;
  expect(piece).toMatchObject({ 1: 'from before', 2: 'two', '@2': '7' });
});
it('another person on the same phone: nothing gets into their backup, and the first one loses nothing', async () => {
  const p = fresh(); p.use(); await p.h.startHistory('t', 'ana');
  p.s.cachePlaintext('1', "ana's", { chat: '7' });
  // What accountChange.ts does when Ben signs in after Ana's sign-in ended by itself.
  expect(p.h.historyOwner(['ana', '12'])).toBeNull();
  expect(p.h.historyOwner(['ben'])).toBe('ana');
  p.h.putAsideUnsaved('ana'); p.s.clearAllE2eeData(); p.h.clearHistory();
  await p.h.startHistory('t2', 'ben'); await setPhrase(p, "ben's password");
  expect(p.s.allPlaintextIds()).toEqual([]);
  expect(mockServer.parts).toEqual([]);
  mockServer.vault = null; p.s.clearAllE2eeData(); p.h.clearHistory();
  await p.h.startHistory('t', 'ana');
  expect(p.s.readPlaintext('1', '7')).toBe("ana's");
  await setPhrase(p, PASS);
  expect((await newPhone()).s.readPlaintext('1', '7')).toBe("ana's");
});
it('knows nothing yet: says so, instead of letting someone set up a second backup', async () => {
  const a = phone('ios', new Map()); await start(a); a.s.cachePlaintext('1', 'one', { chat: '7' }); await a.h.syncNow();
  const b = fresh(); b.use();
  const real = globalThis.fetch;
  (globalThis as any).fetch = async (u: string, i: any) => (u.includes('parts?') ? { ok: false, status: 500 } : real(u, i));
  expect(await b.h.knownHistoryState('t', 'ana')).toBeNull();
  (globalThis as any).fetch = real;
  expect(await b.h.knownHistoryState('t', 'ana')).toBe('waiting');
});
it('two phones set a password at once: the first counts, the second opens with it and everything is together', async () => {
  const a = fresh(); await start(a); a.s.cachePlaintext('1', 'on a', { chat: '7' });
  const b = fresh(); await start(b); b.s.cachePlaintext('2', 'on b', { chat: '7' });
  await setPhrase(a, PASS);
  b.use(); const key = b.h.keyToProtect();
  expect(await b.v.putVault('t', (await b.v.createVault(key, b.h.keyIdOf(key), 'other words here')).vault)).toBe('taken');
  await unlock(b);
  const c = await newPhone();
  expect([c.s.readPlaintext('1', '7'), c.s.readPlaintext('2', '7')]).toEqual(['on a', 'on b']);
});
describe('messages that disappear', () => {
  const HOUR = 3_600_000;
  const now = 1_798_000_000_000;
  it('leave the phone, the backup and every other phone; the rest stays', async () => {
    const a = fresh(); await start(a); await setPhrase(a, PASS);
    for (const id of ['1', '2', '3']) a.s.cachePlaintext(id, `text ${id}`, { chat: '7' });
    a.s.cachePlaintext('2:remote', 'link 2', { chat: '7' });
    a.s.cachePlaintext('2', 'same number, other chat', { chat: '8' });
    await a.h.syncNow();
    const b = await newPhone();
    a.use(); a.h.forgetAt('7', '2', now);
    mockNow = now - HOUR; await start(a);
    expect(a.s.readPlaintext('2', '7')).toBe('text 2'); // by the server's clock it is not time yet
    mockNow = now + HOUR; await start(a); await a.h.syncNow();
    const left = (p: Phone) => { p.use(); return ['1', '2', '2:remote', '3'].map(id => p.s.readPlaintext(id, '7')); };
    expect(left(a)).toEqual(['text 1', null, null, 'text 3']);
    expect(a.s.readPlaintext('2', '8')).toBe('same number, other chat');
    const c = await newPhone();
    expect(left(c)).toEqual(['text 1', null, null, 'text 3']);
    expect(c.s.readPlaintext('2', '8')).toBe('same number, other chat');
    await start(a); expect(left(a)).toEqual(['text 1', null, null, 'text 3']); // and does not come back
    expect(left(b)[0]).toBe('text 1');
  });
  it('never send a piece again that this phone cannot read whole, or that another phone still adds to', async () => {
    const a = fresh(); await start(a); await setPhrase(a, PASS);
    a.s.cachePlaintext('1', 'one', { chat: '7' }); a.s.cachePlaintext('2', 'two', { chat: '7' }); await a.h.syncNow();
    const b = await newPhone(); const before = mockServer.parts.map(p => p.blob);
    b.h.forgetAt('7', '1', now); mockNow = now + HOUR; await start(b); await b.h.syncNow();
    expect(b.s.readPlaintext('1', '7')).toBeNull();
    expect(mockServer.parts.map(p => p.blob)).toEqual(before); // a's open piece
    a.use(); a.s.forgetPlaintext(['2']); a.h.forgetAt('7', '1', now); await start(a); await a.h.syncNow();
    expect((await newPhone()).s.readPlaintext('2', '7')).toBe('two');
  });
  it('the timer itself is on a new phone before any chat is opened, for that chat only', async () => {
    const a = fresh(); await start(a); await setPhrase(a, PASS);
    a.d.applyTimerMessage('v1:7', 86_400, 1000); a.d.applyTimerMessage('v1:7', 0, 5000); await a.h.syncNow();
    const b = await newPhone();
    const timer = b.d.effectiveTimer('v1:7', null);
    expect([b.d.isExpired(2000, timer, now), b.d.isExpired(6000, timer, now)]).toEqual([true, false]);
    expect(b.d.readChatTimer('v2:7')).toBeNull();
  });
  it('a timer saved before chats had full names moves to the chat it came from', () => {
    const a = fresh(); a.use();
    a.d.applyTimerMessage('7', 86_400, 1000); a.d.applyTimerMessage('7', 0, 5000);
    expect(a.d.readChatTimer('v2:7')?.seconds).toBe(0);
    a.d.applyTimerMessage('v1:7', 0, 5000);
    expect(a.d.isExpired(2000, a.d.effectiveTimer('v1:7', null), now)).toBe(true);
    expect(a.d.readChatTimer('v2:7')).toBeNull();
  });
});

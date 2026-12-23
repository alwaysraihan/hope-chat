/** Several phones of one person, one server. Each phone is its own copy of the app's modules. */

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
const reply = (status: number, responseObject: unknown = null) => ({ ok: status === 200, status, json: async () => ({ responseObject }) });
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  if (!mockServer.online) throw new Error('offline');
  if (url.endsWith('/vault')) {
    if (init.method === 'PUT') { mockServer.vault = JSON.parse(init.body); return reply(200); }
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

type Phone = { h: typeof import('../archive'); s: typeof import('../sessionStore'); v: typeof import('../masterKey'); use(): void };
function phone(os: 'ios' | 'android' = 'ios', cloud = mockCloud): Phone {
  const me = { disk: new Map(), os, cloud };
  mockPhone = me;
  let out!: Phone;
  jest.isolateModules(() => { out = { h: require('../archive'), s: require('../sessionStore'), v: require('../masterKey'), use: () => { mockPhone = me; } }; });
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
beforeEach(() => { mockServer.parts = []; mockServer.vault = null; mockServer.online = true; mockServer.puts = 0; mockCloud.clear(); mockEvents.mockClear(); });
const settle = () => new Promise<void>(r => setTimeout(() => r(), 5));

it('iPhone to new iPhone: everything is back by itself, and the server saw only sealed pieces', async () => {
  const a = phone();
  await start(a);
  a.s.cachePlaintext('1', 'hello secret');
  await a.h.syncNow();
  expect(JSON.stringify(mockServer)).not.toContain('secret');
  const b = phone();
  await start(b);
  expect(b.s.readPlaintext('1')).toBe('hello secret');
  expect(b.h.historyState()).toBe('device');
  expect(mockEvents).toHaveBeenCalledWith(b.h.HISTORY_RESTORED_EVENT);
});
it('Android: saves nothing before a passphrase; then any phone opens it with the passphrase or the code', async () => {
  const a = phone('android');
  await start(a);
  a.s.cachePlaintext('1', 'আমি');
  await a.h.syncNow();
  expect(a.h.historyState()).toBe('unset');
  expect(mockServer.parts).toHaveLength(0);
  const code = await setPhrase(a, 'my long phrase');
  await settle();
  await a.h.syncNow();
  for (const [secret, mode] of [['my long phrase', 'passphrase'], [code, 'recovery'], [code.replace(/-/g, ' '), 'recovery']] as const) {
    const b = phone('ios', new Map());
    await start(b);
    expect(b.h.historyState()).toBe('locked');
    expect(await b.v.openVault(mockServer.vault, 'wrong phrase', 'passphrase')).toBeNull();
    expect(await b.h.useHistoryKey((await b.v.openVault(mockServer.vault, secret, mode))!)).toBe(1);
    expect(b.s.readPlaintext('1')).toBe('আমি');
  }
});
it('a phone without the key never makes a second one, and its own messages are saved after unlocking', async () => {
  const a = phone();
  await start(a);
  a.s.cachePlaintext('1', 'old');
  await a.h.syncNow();
  const b = phone('android');
  await start(b);
  expect(b.h.historyState()).toBe('waiting');
  b.s.cachePlaintext('2', 'read on b');
  await b.h.syncNow();
  expect(mockServer.parts).toHaveLength(1);
  await setPhrase(a, 'my long phrase');
  await start(b);
  expect(b.h.historyState()).toBe('locked');
  b.use();
  await b.h.useHistoryKey((await b.v.openVault(mockServer.vault, 'my long phrase'))!);
  await settle(); await b.h.syncNow();
  expect(b.s.readPlaintext('1')).toBe('old');
  await start(a);
  expect(a.s.readPlaintext('2')).toBe('read on b');
});
it('years of messages: small pieces, nothing sent twice for no reason, old-format messages left out', async () => {
  const a = phone();
  await start(a);
  for (let i = 0; i < 3000; i++) a.s.cachePlaintext(`m${i}`, `message number ${i} `.repeat(5));
  a.s.cachePlaintext('old', 'old format', { backedUp: false });
  await a.h.syncNow();
  expect(Math.max(...mockServer.parts.map(p => p.blob.length))).toBeLessThan(60_000);
  const before = mockServer.puts;
  await start(a);
  expect(mockServer.puts).toBe(before);
  const b = phone();
  await start(b);
  expect(b.s.allPlaintextIds()).toHaveLength(3000);
  expect(mockServer.puts).toBe(before); // restoring uploads nothing
});
it('offline: nothing is lost, nothing is replaced; sign-out leaves nothing behind', async () => {
  const a = phone();
  await start(a);
  mockServer.online = false;
  a.s.cachePlaintext('1', 'written offline');
  expect(await a.h.syncNow()).toBe(false);
  const b = phone('ios', new Map());
  await start(b);
  expect(b.h.historyKey()).toBeNull();
  mockServer.online = true;
  a.use();
  expect(await a.h.syncNow()).toBe(true);
  expect(mockServer.parts).toHaveLength(1);
  a.h.clearHistory();
  a.s.clearAllE2eeData();
  expect([...(mockPhone.disk.get('hopechat-e2ee-history-v1.locked') ?? new Map()).keys()].filter(k => k !== '__hc_opened')).toEqual([]);
  await start(a);
  expect(a.s.readPlaintext('1')).toBe('written offline');
});
it('a changed or swapped piece is ignored', async () => {
  const a = phone();
  await start(a);
  a.s.cachePlaintext('1', 'one'); await a.h.syncNow();
  const good = mockServer.parts[0]!;
  mockServer.parts = [{ ...good, partId: 'another-name-1' }, { ...good, partId: 'x2', blob: good.blob.slice(0, -6) + 'AAAA==' }];
  const b = phone();
  await start(b);
  expect(b.s.allPlaintextIds()).toEqual([]);
});

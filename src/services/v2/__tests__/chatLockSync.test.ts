import {
  hideChat, isChatHidden, isChatUnlocked, lockKeyOf, lockedChatIds, publishRedaction, privateChatKeys,
  __setStoreForTests, attemptUnlockAsync, getAttempts, getChatLock, hashSecret, hashSecretAsync, isChatLocked,
  removeChatLock, setChatLock, setLockOwner, syncChatLocks, updateChatLock, type KV,
} from '../chatLock';
import { v2Request } from '../v2Http';

jest.mock('react-native-mmkv', () => ({ createMMKV: jest.fn() }));
jest.mock('../v2Http', () => ({ v2Request: jest.fn(), enc: encodeURIComponent }));

const mem = (): KV => {
  const data = new Map<string, string>();
  return { getString: k => data.get(k), set: (k, v) => void data.set(k, v), remove: k => data.delete(k) };
};
const request = v2Request as jest.Mock;
const ok = (data: unknown) => ({ ok: true, status: 200, unavailable: false, data, errorBody: null, message: '' });
const down = { ok: false, status: 0, unavailable: true, data: null, errorBody: null, message: '' };
const remote = (over: object = {}) => ({ chatId: 'v1:7', len: 4, since: 1, autoLock: 60, showInList: true, version: 100, passcodeSet: true, ...over });

/** A tiny server: the list it returns, and replies per method. */
let serverLocks: object[] = [];
let replies: Partial<Record<string, (path: string, body: any) => unknown>> = {};
const calls = (method: string) => request.mock.calls.filter(c => c[0] === method);
const flush = () => new Promise(r => setTimeout(r, 5));

beforeEach(() => {
  __setStoreForTests(mem());
  serverLocks = [];
  replies = {};
  request.mockReset();
  request.mockImplementation(async (method: string, path: string, body: unknown) =>
    replies[method]?.(path, body) ?? (method === 'GET' ? ok({ locks: serverLocks }) : ok({})));
});

it('hashes the same way with and without breaks', async () => {
  const a = hashSecret('4096', 'abcd');
  expect(await hashSecretAsync('4096', 'abcd')).toEqual(a);
});

it('sends nothing before an account is known', async () => {
  setChatLock('v1:7', '4096');
  await syncChatLocks();
  expect(request).not.toHaveBeenCalled();
});

it('uploads a lock made before sync without a passcode, then the passcode on the next correct entry', async () => {
  setChatLock('v1:7', '4096');
  await setLockOwner('me');
  await syncChatLocks();
  expect(calls('PUT')).toHaveLength(1);
  expect(calls('PUT')[0][2]).not.toHaveProperty('passcode');
  replies.PUT = () => ok({ applied: true, lock: remote() });
  expect((await attemptUnlockAsync('v1:7', '4096')).ok).toBe(true);
  await flush();
  expect(calls('PUT')[1][2]).toMatchObject({ passcode: '4096', ifVersion: 0 });
  expect(getChatLock('v1:7')).toMatchObject({ version: 100, pending: false, passcodeSet: true });
});

it('brings a lock from another device, checks it online once, then works offline', async () => {
  serverLocks = [remote()];
  await setLockOwner('me');
  await syncChatLocks();
  expect(isChatLocked('v1:7')).toBe(true);
  replies.POST = () => down;
  expect(await attemptUnlockAsync('v1:7', '4096')).toMatchObject({ ok: false, reason: 'offline' });
  expect(getAttempts('v1:7').fails).toBe(0);
  replies.POST = (_p, body) => ok({ valid: body.passcode === '4096', version: 100, fails: 1, retryAfterMs: 0 });
  expect(await attemptUnlockAsync('v1:7', '1111')).toMatchObject({ ok: false, triesLeft: 4 });
  expect((await attemptUnlockAsync('v1:7', '4096')).ok).toBe(true);
  replies.POST = () => down;
  expect((await attemptUnlockAsync('v1:7', '4096')).ok).toBe(true);
});

it('drops the old local passcode when another device changed it', async () => {
  replies.PUT = () => ok({ applied: true, lock: remote() });
  await setLockOwner('me');
  setChatLock('v1:7', '4096');
  await flush();
  serverLocks = [remote({ version: 200 })];
  await syncChatLocks();
  expect(getChatLock('v1:7')).toMatchObject({ hash: '', version: 200 });
});

it('removes locks removed elsewhere and does not bring back one removed offline', async () => {
  serverLocks = [remote()];
  await setLockOwner('me');
  await syncChatLocks();
  serverLocks = [];
  await syncChatLocks();
  expect(isChatLocked('v1:7')).toBe(false);

  serverLocks = [remote()];
  await flush();
  await syncChatLocks();
  replies.DELETE = () => down;
  removeChatLock('v1:7');
  await flush();
  await syncChatLocks();
  expect(isChatLocked('v1:7')).toBe(false);
});

it('retries a setting changed offline', async () => {
  serverLocks = [remote()];
  await setLockOwner('me');
  await syncChatLocks();
  replies.PATCH = () => down;
  updateChatLock('v1:7', { showInList: false });
  await flush();
  await syncChatLocks();
  expect(getChatLock('v1:7')).toMatchObject({ showInList: false, settingsDirty: true });
  replies.PATCH = () => ok({});
  await syncChatLocks();
  expect(getChatLock('v1:7')!.settingsDirty).toBe(false);
});

it('keys locks by system, and treats a bare id as both', () => {
  expect([lockKeyOf({ id: 5, isV1Chat: true }), lockKeyOf({ id: 5, isV1Chat: false }), lockKeyOf({ id: 5, isGroup: true }), lockKeyOf({ id: 5 })])
    .toEqual(['v1:5', 'v2:5', 'v2:5', '5']);
  setChatLock('v1:5', '4096');
  expect([isChatLocked('v1:5'), isChatLocked('v2:5'), isChatLocked('5')]).toEqual([true, false, true]);
});

it('moves locks and hidden chats saved by bare id to both systems', async () => {
  const kv = mem();
  __setStoreForTests(kv);
  const old = { ...hashSecret('4096', 'abcd'), len: 4, since: 1, autoLock: 60, showInList: true, synced: true };
  kv.set('locks_v1', JSON.stringify({ '5': old }));
  kv.set('attempts_5', JSON.stringify({ fails: 4, until: 0 }));
  kv.set('hidden_v1', JSON.stringify(['9']));
  expect(lockedChatIds()).toEqual(['v1:5', 'v2:5']);
  expect([isChatLocked('v1:5'), isChatLocked('v2:5'), isChatHidden('v1:9'), isChatHidden('v2:9')]).toEqual([true, true, true, true]);
  expect(getAttempts('v2:5').fails).toBe(4);
  // Not "removed on another device": the new keys simply have not been uploaded yet.
  await setLockOwner('me');
  await syncChatLocks();
  expect(lockedChatIds()).toEqual(['v1:5', 'v2:5']);
  // The one passcode they share opens both through the bare id.
  expect((await attemptUnlockAsync('5', '4096')).ok).toBe(true);
  expect([isChatUnlocked('v1:5'), isChatUnlocked('v2:5')]).toEqual([true, true]);
});

it('tells the server which chats to redact, once, and again when that changes', async () => {
  await setLockOwner('me');
  setChatLock('v1:5', '4096');
  hideChat('v2:9');
  expect(privateChatKeys()).toEqual(['v1:5', 'v2:9']);
  replies.PUT = () => ok({});
  const flags = () => calls('PUT').filter(c => c[1].endsWith('/device-privacy')).map(c => [c[1], c[2].locked, c[2].hidden]);
  await publishRedaction();
  await publishRedaction();
  expect(flags()).toEqual([['/api/v2/chats/5/device-privacy', true, false], ['/api/v2/chats/9/device-privacy', false, true]]);
  removeChatLock('v1:5');
  await publishRedaction();
  expect(flags()[2]).toEqual(['/api/v2/chats/5/device-privacy', false, false]);
});

it('stays locked and asks for a reset when the server can no longer verify the passcode', async () => {
  serverLocks = [remote()];
  await setLockOwner('me');
  await syncChatLocks();
  replies.POST = () => ({
    ok: false, status: 409, unavailable: false, data: null, message: '',
    errorBody: { code: 'PASSCODE_RESET_REQUIRED', reason: 'PASSCODE_RESET_REQUIRED' },
  });
  expect(await attemptUnlockAsync('v1:7', '4096')).toMatchObject({ ok: false, paused: false, reason: 'reset' });
  expect([isChatLocked('v1:7'), isChatUnlocked('v1:7'), getAttempts('v1:7').fails]).toEqual([true, false, 0]);
  // The reset flow removes the lock once the account password is confirmed.
  removeChatLock('v1:7');
  expect(isChatLocked('v1:7')).toBe(false);
});

it('keeps each account’s locks apart on a shared phone', async () => {
  await setLockOwner('a');
  setChatLock('v1:7', '4096');
  await setLockOwner('b');
  expect(isChatLocked('v1:7')).toBe(false);
  await setLockOwner('a');
  expect(isChatLocked('v1:7')).toBe(true);
});

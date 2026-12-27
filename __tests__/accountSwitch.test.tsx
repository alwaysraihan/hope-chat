/**
 * Continue with the Hopenity account, log out, sign in with another email: that second account must stay, whatever
 * Hopenity does meanwhile. Real store, real start-up code; only the phone's storage and the network are pretend.
 */
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

type Kv = { m: Map<string, unknown>; ls: Set<(k: string) => void> };
jest.mock('react-native-mmkv', () => {
  const mockKvs = new Map<string, Kv>();
  return {
  mockKvs,
  createMMKV: ({ id }: { id: string }) => {
    if (!mockKvs.has(id)) mockKvs.set(id, { m: new Map(), ls: new Set() });
    const { m, ls } = mockKvs.get(id)!;
    const tell = (k: string) => [...ls].forEach(l => l(k));
    return {
      getString: (k: string) => m.get(k), getBoolean: (k: string) => m.get(k), getNumber: (k: string) => m.get(k),
      set: (k: string, v: unknown) => { m.set(k, v); tell(k); },
      remove: (k: string) => { m.delete(k); tell(k); },
      contains: (k: string) => m.has(k), getAllKeys: () => [...m.keys()], clearAll: () => m.clear(),
      addOnValueChangedListener: (l: (k: string) => void) => { ls.add(l); return { remove: () => ls.delete(l) }; },
    };
  },
  };
});
jest.mock('react-native-get-random-values', () => ({}));
jest.mock('../src/services/otherAccountSignIn', () => ({ otherAccountRequested: () => false, clearOtherAccountRequest: () => undefined }));
jest.mock('../src/services/appConfig', () => ({}));
jest.mock('../src/services/notifications/notificationShared', () => ({ syncNotificationSharedStore: () => undefined }));
jest.mock('../src/services/accountChange', () => ({ beforeSignIn: () => undefined }));
jest.mock('../src/services/accountProfile', () => ({ savedAccountProfile: () => null, fetchAccountProfile: async () => null }));
const mockAsk = jest.fn();
jest.mock('../src/services/chatService', () => ({ validateHopeChatAccessToken: (t: string) => mockAsk(t) }));

import { Provider } from 'react-redux';
import AuthBootstrap from '../src/components/AuthBootstrap';
import { store } from '../src/redux/store';
import { clearAuth, logOut, setHopenitySession } from '../src/redux/features/auth/authSlice';
import { chooseOwnAccount, followHopenity, forgetSession } from '../src/services/ownSession';
import { sessionRefused } from '../src/services/sessionEnded';
import { getHopeChatHopenityMMKV } from '../src/services/hopenitySharedAuth';
import { login } from '../src/services/loginApi';

const { mockKvs } = jest.requireMock('react-native-mmkv') as { mockKvs: Map<string, Kv> };
const jwt = (c: string) => `${c.repeat(20)}.${c.repeat(20)}.${c.repeat(30)}`;
const person = (id: string, token: string) => ({ token, isLogin: true, user: { user_id: id, name: id } });
const amy = person('amy', jwt('a'));
const bob = person('bob', jwt('b'));
const hopenity = (v: object | null) => {
  const s = getHopeChatHopenityMMKV();
  if (v) s.set('user', JSON.stringify(v)); else s.remove('user');
};
const now = () => { const a = store.getState().auth; return a.token ? a.profile?.userId ?? null : null; };
let app: ReactTestRenderer | null = null;
const open = async () => { await act(async () => { app = create(<Provider store={store}><AuthBootstrap /></Provider>); }); };
const close = async () => { await act(async () => { app?.unmount(); }); app = null; };
const pass = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const run = (f: () => unknown) => act(async () => { await f(); });
const logout = () => run(() => { forgetSession(); store.dispatch(logOut()); });
const continueAsAmy = () => run(() => { followHopenity(amy); store.dispatch(setHopenitySession({ blob: amy })); });
const emailLogin = () => run(async () => {
  globalThis.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ responseObject: { token: bob.token, user: bob.user } }) })) as never;
  expect(await login(store.dispatch, { email: 'bob@mail.com', password: 'x' })).toEqual({ kind: 'in' });
});

beforeEach(async () => {
  jest.useFakeTimers();
  mockKvs.forEach(k => k.m.clear());
  store.dispatch(clearAuth());
  mockAsk.mockReset().mockResolvedValue('valid');
  hopenity(amy);
  await open();
});
afterEach(async () => { await close(); jest.useRealTimers(); });

const secondAccount = async () => { await continueAsAmy(); await logout(); await emailLogin(); expect(now()).toBe('bob'); };

test('the second account stays when Hopenity renews, changes or ends its own login', async () => {
  await secondAccount();
  await run(() => hopenity(person('amy', jwt('c'))));
  expect(now()).toBe('bob');
  await run(() => hopenity(null));
  await pass(5000);
  expect(now()).toBe('bob');
  await run(() => hopenity(person('cat', jwt('d'))));
  expect(now()).toBe('bob');
});

test('Hopenity keeps its own login', async () => {
  await secondAccount();
  expect(JSON.parse(getHopeChatHopenityMMKV().getString('user')!).user.user_id).toBe('amy');
});

test('the second account is there again after the app was closed', async () => {
  await secondAccount();
  await close();
  store.dispatch(clearAuth());
  await open();
  expect(now()).toBe('bob');
});

test('after a log out Hopenity does not sign anyone in, now or at the next start', async () => {
  await continueAsAmy();
  await logout();
  await run(() => hopenity(person('amy', jwt('c'))));
  expect(now()).toBeNull();
  await close();
  await open();
  expect(now()).toBeNull();
});

test('a late refusal of the first account does not end the second', async () => {
  await secondAccount();
  mockAsk.mockResolvedValue('unauthorized');
  await run(() => sessionRefused(amy.token));
  expect(now()).toBe('bob');
});

test('one refusal is asked again; only a login that really ended signs out, and the next start does not flash it', async () => {
  await secondAccount();
  const refuse = () => act(async () => { const p = sessionRefused(bob.token); await jest.advanceTimersByTimeAsync(2000); await p; });
  await refuse();
  expect(now()).toBe('bob');
  mockAsk.mockResolvedValue('unavailable');
  await refuse();
  expect(now()).toBe('bob');
  mockAsk.mockResolvedValue('unauthorized');
  await refuse();
  expect(now()).toBeNull();
  await close();
  await open();
  expect(now()).toBeNull();
  await run(() => { chooseOwnAccount(bob); store.dispatch(setHopenitySession({ blob: bob })); });
  await close();
  store.dispatch(clearAuth());
  await open();
  expect(now()).toBe('bob');
});

test('following Hopenity: a renewed login is taken, a rewrite is not a log out, a real log out is', async () => {
  await continueAsAmy();
  await run(() => hopenity(null));
  await run(() => hopenity(person('amy', jwt('c'))));
  await pass(5000);
  expect(store.getState().auth.token).toBe(jwt('c'));
  await run(() => hopenity(null));
  await pass(5000);
  expect(now()).toBeNull();
});

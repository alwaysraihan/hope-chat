/** "Forgot passcode" accepts only the account signed in on this phone. */
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, NativeModules: {} }));
jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined }) }));
jest.mock('react-native-keychain', () => ({ ACCESS_CONTROL: {}, ACCESSIBLE: {}, BIOMETRY_TYPE: {} }));

import { verifyAccountPassword } from '../src/services/v2/chatLock';

const reply = (ok: boolean, responseObject: unknown) => {
  (globalThis as any).fetch = jest.fn(async () => ({ ok, json: async () => ({ responseObject }) }));
};

test('own login passes', async () => {
  reply(true, { token: 't', user: { id: 7, user_id: 'u-me' } });
  expect(await verifyAccountPassword('me@x.com', 'pw', 'u-me')).toEqual({ ok: true });
});
test("someone else's correct login is refused", async () => {
  reply(true, { token: 't', user: { id: 8, user_id: 'u-other' } });
  expect(await verifyAccountPassword('other@x.com', 'pw', 'u-me')).toEqual({ ok: false, otherAccount: true });
});
test('a wrong password, a reply without a session and an unknown account are refused', async () => {
  reply(false, { message: 'Wrong password' });
  expect((await verifyAccountPassword('me@x.com', 'pw', 'u-me')).ok).toBe(false);
  reply(true, { user: { user_id: 'u-me' } });
  expect((await verifyAccountPassword('me@x.com', 'pw', 'u-me')).ok).toBe(false);
  reply(true, { token: 't' });
  expect((await verifyAccountPassword('me@x.com', 'pw', '')).ok).toBe(false);
});

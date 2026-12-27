/** Logging in with email, phone or username, and the code for a new phone. */
const mockSaved = jest.fn();
jest.mock('react-native-get-random-values', () => ({}));
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const m = new Map<string, unknown>();
    return { getString: (k: string) => m.get(k), getBoolean: (k: string) => m.get(k), set: (k: string, v: unknown) => m.set(k, v), remove: (k: string) => m.delete(k) };
  },
}));
jest.mock('../src/services/appConfig', () => ({}));
jest.mock('../src/services/notifications/notificationShared', () => ({ syncNotificationSharedStore: () => undefined }));
jest.mock('../src/services/hopenitySharedAuth', () => ({
  persistHopenityUser: (b: unknown) => mockSaved(b),
  userIdFromBlob: (b: { user?: { user_id?: string } }) => b?.user?.user_id ?? 'me',
}));

import { loginCopy } from '../src/i18n/loginCopy';
import { installId, login, sendLoginCode, verifyLoginCode, resetPassword } from '../src/services/loginApi';
import { loginIdKind, readLoginId } from '../src/utils/loginIdentifier';

const JWT = `${'a'.repeat(20)}.${'b'.repeat(20)}.${'c'.repeat(20)}`;
const calls: { path: string; body: any; headers: Record<string, string> }[] = [];
let replies: Record<string, { status: number; body: unknown } | 'offline'> = {};
const dispatch = jest.fn();

beforeEach(() => {
  calls.length = 0;
  replies = {};
  jest.clearAllMocks();
  (globalThis as any).fetch = jest.fn(async (url: string, init: any) => {
    const path = url.split('/api/v1/auth/')[1];
    calls.push({ path, body: init.body ? JSON.parse(init.body) : null, headers: init.headers });
    const r = replies[path];
    if (r === 'offline') throw new TypeError('Network request failed');
    const { status, body } = r ?? { status: 404, body: { message: 'Not Found' } };
    return { ok: status < 400, status, json: async () => body };
  });
});

const signedIn = { status: 200, body: { responseObject: { token: JWT, user: { user_id: 'u1', name: 'Rahim' } } } };
const waiting = { status: 202, body: { responseObject: { requiresApproval: true, requestToken: 'tok', deviceName: 'iPhone', hasTrustedDevicesForApproval: false } } };

test('reads what was typed as an email, a phone number or a username', () => {
  expect(readLoginId(' me@mail.com ')).toEqual({ email: 'me@mail.com' });
  for (const p of ['01712345678', '+880 1712-345678', '8801712345678', '1712345678', '008801712345678', '০১৭১২৩৪৫৬৭৮']) {
    expect(readLoginId(p)).toEqual({ phoneNumber: '+8801712345678' });
  }
  expect(readLoginId('abukawsar')).toEqual({ username: 'abukawsar' });
  expect(readLoginId('@abu.kawsar_1')).toEqual({ username: 'abu.kawsar_1' });
  expect(readLoginId('rahim01712345678')).toEqual({ username: 'rahim01712345678' });
  for (const bad of ['', 'ab', 'abu kawsar', 'me@mail', 'আবু']) expect(readLoginId(bad)).toBeNull();
});

test('knows which hint fits a half-typed login', () => {
  expect(['me@mail', '0171234', 'ab', '@ab', 'abu kawsar'].map(loginIdKind)).toEqual(['email', 'phone', 'username', 'username', 'username']);
});

test('signs in with a username, sends the password as typed and always names the same phone', async () => {
  replies.login = signedIn;
  expect(await login(dispatch, { username: 'abukawsar', password: ' pass ' })).toEqual({ kind: 'in' });
  await login(dispatch, { username: 'abukawsar', password: 'x' });
  expect(calls[0].body).toEqual({ username: 'abukawsar', password: ' pass ' });
  expect(calls[0].headers['x-device-id']).toMatch(/^hc-[0-9a-f]{32}$/);
  expect(calls[1].headers['x-device-id']).toBe(installId());
  expect(calls[0].headers['x-device-name']).toMatch(/^HopeChat on [\x20-\x7e]+$/);
  expect(mockSaved).toHaveBeenCalledTimes(2);
  expect(dispatch).toHaveBeenCalledTimes(2);
});

test('a new phone waits: nothing is opened yet', async () => {
  replies.login = waiting;
  expect(await login(dispatch, { username: 'abukawsar', password: 'x' })).toMatchObject({ kind: 'pending', pending: { requestToken: 'tok', hasTrustedDevices: false } });
  expect(dispatch).not.toHaveBeenCalled();
});

test('says why a login failed, and never opens an account that is being deleted', async () => {
  const why = async (reply: (typeof replies)[string]) => {
    replies.login = reply;
    const r = await login(dispatch, { username: 'abukawsar', password: 'x' });
    return r.kind === 'failed' ? r.why : r.kind;
  };
  expect(await why('offline')).toBe('offline');
  expect(await why({ status: 401, body: { message: 'Invalid identifier or password' } })).toBe('wrong');
  expect(await why({ status: 401, body: { message: 'This account uses Google login.' } })).toBe('google');
  expect(await why({ status: 401, body: { message: 'Invalid identifier or password', responseObject: { code: 'NO_ACCOUNT' } } })).toBe('no_account');
  expect(await why({ status: 401, body: { message: 'Invalid identifier or password', responseObject: { code: 'WRONG_PASSWORD' } } })).toBe('wrong_password');
  expect(await why({ status: 429, body: {} })).toBe('too_many');
  expect(await why({ status: 200, body: { responseObject: {} } })).toBe('server');
  expect(await why({ status: 200, body: { responseObject: { token: JWT, user: { user_id: 'u1', scheduled_deletion_at: '2027-01-20' } } } })).toBe('deleting');
  expect(dispatch).not.toHaveBeenCalled();
});

test('the code goes to the account behind the login, and signs in', async () => {
  replies['device-approvals/tok/send-code'] = { status: 200, body: { responseObject: { sentTo: 'ra***@mail.com' } } };
  replies['device-approvals/tok/verify-code'] = { status: 400, body: { responseObject: { code: 'CODE_WRONG' } } };
  expect(await sendLoginCode('tok', { username: 'abukawsar' })).toEqual({ kind: 'sent', sentTo: 'ra***@mail.com' });
  expect(await verifyLoginCode(dispatch, 'tok', { username: 'abukawsar' }, '111111')).toMatchObject({ why: 'code_wrong' });
  replies['device-approvals/tok/verify-code'] = signedIn;
  expect(await verifyLoginCode(dispatch, 'tok', { username: 'abukawsar' }, '123456')).toEqual({ kind: 'in' });
});

test('with a server that does not know those routes yet: email still works, a username is told what to do', async () => {
  replies['send-otp'] = { status: 200, body: { responseObject: {} } };
  replies['verify-otp'] = signedIn;
  expect(await sendLoginCode('tok', { email: 'rahim@mail.com' })).toEqual({ kind: 'sent', sentTo: 'ra***@mail.com' });
  expect(calls.at(-1)?.body).toEqual({ email: 'rahim@mail.com', forceOTP: true });
  expect(await verifyLoginCode(dispatch, 'tok', { email: 'rahim@mail.com' }, '123456')).toEqual({ kind: 'in' });
  calls.length = 0;
  expect(await sendLoginCode('tok', { username: 'abukawsar' })).toMatchObject({ why: 'no_address' });
  expect(calls).toHaveLength(1);
});

test('a new password is saved with the code', async () => {
  replies['reset-password'] = { status: 200, body: {} };
  expect(await resetPassword({ email: 'a@b.co' }, '123456', 'secret1')).toEqual({ kind: 'done' });
  expect(calls[0].body).toEqual({ email: 'a@b.co', otp: '123456', newPassword: 'secret1' });
  replies['reset-password'] = { status: 400, body: {} };
  expect(await resetPassword({ email: 'a@b.co' }, '1', 'secret1')).toMatchObject({ why: 'code_wrong' });
});

test('both languages have every text and the same blanks', () => {
  const en = loginCopy('en'), bn = loginCopy('bn');
  for (const k of Object.keys(en) as (keyof typeof en)[]) {
    expect(bn[k]).toBeTruthy();
    expect(bn[k].match(/\{\w+\}/g)).toEqual(en[k].match(/\{\w+\}/g));
  }
});

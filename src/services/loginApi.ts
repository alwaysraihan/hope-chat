import { Platform } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import 'react-native-get-random-values';
import { API_BASE_URL } from '../config/env';
import type { AppDispatch } from '../redux/store';
import { setHopenitySession } from '../redux/features/auth/authSlice';
import { extractLoginSessionBlob } from '../utils/extractLoginSession';
import type { LoginId } from '../utils/loginIdentifier';
import { setOwnAccount } from './chatPrefs';
import { normalizeHopenityPersistedBlob } from './hopenitySessionNormalize';
import { persistHopenityUser, userIdFromBlob } from './hopenitySharedAuth';

/** Signing in to HopeChat with a password: the same server steps as Hopenity's own login. */
export type LoginPayload = LoginId & { password: string };

export type PendingLogin = {
  requestToken: string;
  deviceName?: string;
  expiresAt?: string;
  /** False: no other phone could approve this, so only a code helps. */
  hasTrustedDevices: boolean;
};

const kv = createMMKV({ id: 'hopechat-device-v1' });

/**
 * Names this install to the server. Without it the server guesses the phone from its network address, and the same
 * phone counts as a new device on every new Wi-Fi. Kept on logout: it is the phone, not the account.
 */
export function installId(): string {
  const old = kv.getString('id');
  if (old) return old;
  const bytes = (globalThis as unknown as { crypto: { getRandomValues(a: Uint8Array): Uint8Array } }).crypto.getRandomValues(new Uint8Array(16));
  const id = `hc-${Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')}`;
  kv.set('id', id);
  return id;
}

/** "HopeChat on iPhone, iOS 27.2": what the owner reads in the approval request and in the code email. */
function phoneName(): string {
  const k = Platform.constants as { Brand?: string; Model?: string; interfaceIdiom?: string; osVersion?: string; Release?: string };
  const name = Platform.OS === 'ios'
    ? `${k.interfaceIdiom === 'pad' ? 'iPad' : 'iPhone'}, iOS ${k.osVersion ?? Platform.Version}`
    : `${k.Brand ?? ''} ${k.Model ?? 'phone'}, Android ${k.Release ?? ''}`;
  // Header values must be plain ASCII.
  return `HopeChat on ${name}`.replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

type Reply = { ok: boolean; status: number; data: Record<string, any> | null; code?: string; message: string };

/** status 0 = no answer (offline or timed out). Only for sign-in: a signed-in request must not carry this id. */
async function call(path: string, body?: object): Promise<Reply> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 25_000);
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'x-device-id': installId(), 'x-device-name': phoneName() },
      body: body ? JSON.stringify(body) : undefined,
      signal: stop.signal,
    });
    const json = await res.json().catch(() => null);
    const data = json?.responseObject ?? null;
    return { ok: res.ok, status: res.status, data: data ?? (res.ok ? json : null), code: data?.code, message: String(json?.message ?? '') };
  } catch {
    return { ok: false, status: 0, data: null, message: '' };
  } finally {
    clearTimeout(timer);
  }
}

/** Why something did not work. `server` carries the server's own words. */
export type LoginProblem = 'offline' | 'no_account' | 'wrong_password' | 'wrong' | 'google' | 'too_many' | 'code_wrong' | 'closed' | 'no_address' | 'deleting' | 'phone_off' | 'server';
export type Failed = { kind: 'failed'; why: LoginProblem; message: string };
export type LoginResult = { kind: 'in' } | { kind: 'pending'; pending: PendingLogin } | Failed;

const failed = (why: LoginProblem, message = ''): Failed => ({ kind: 'failed', why, message });

function problem(r: Reply): Failed {
  if (r.status === 0) return failed('offline');
  if (r.status === 429) return failed('too_many');
  if (r.code === 'CODE_WRONG') return failed('code_wrong');
  if (r.code === 'REQUEST_CLOSED') return failed('closed');
  if (r.code === 'NO_ADDRESS') return failed('no_address');
  return failed('server', r.message);
}

/** Opens the app with a signed-in answer, or says that approval is needed first. */
function finish(dispatch: AppDispatch, r: Reply, label: string): LoginResult {
  const d = r.data;
  if (d?.requiresApproval && d.requestToken) {
    return { kind: 'pending', pending: { requestToken: d.requestToken, deviceName: d.deviceName ?? undefined, expiresAt: d.expiresAt, hasTrustedDevices: d.hasTrustedDevicesForApproval !== false } };
  }
  const blob = normalizeHopenityPersistedBlob(extractLoginSessionBlob(d, label));
  if (!blob?.token) return failed('server');
  // Being deleted: only Hopenity can stop that, so don't open the account here.
  if ((blob.user as { scheduled_deletion_at?: string | null } | null)?.scheduled_deletion_at) return failed('deleting');
  setOwnAccount(userIdFromBlob(blob));
  persistHopenityUser(blob);
  dispatch(setHopenitySession({ blob }));
  return { kind: 'in' };
}

const labelOf = (id: LoginId) => id.email ?? id.username ?? id.phoneNumber ?? 'Hopenity user';

export async function login(dispatch: AppDispatch, payload: LoginPayload): Promise<LoginResult> {
  const r = await call('login', payload);
  if (r.ok) return finish(dispatch, r, labelOf(payload));
  if (r.code === 'NO_ACCOUNT') return failed('no_account');
  if (r.code === 'WRONG_PASSWORD') return failed('wrong_password');
  // A server from before those codes does not say which of the two it was.
  if (r.status === 401) return failed(/google/i.test(r.message) ? 'google' : 'wrong');
  return problem(r);
}

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'DENIED' | 'EXPIRED';

/** null = could not ask right now. */
export async function approvalStatus(requestToken: string): Promise<ApprovalStatus | null> {
  const r = await call(`device-approvals/${encodeURIComponent(requestToken)}/status`);
  if (r.status === 404) return 'EXPIRED';
  return r.ok && r.data?.status ? (r.data.status as ApprovalStatus) : null;
}

/** A server from before the code-by-request routes answers 404 without a reason. */
const oldServer = (r: Reply) => r.status === 404 && !r.code;

/** Sends the login code to the account's own email or phone. `sentTo` is already masked. */
export async function sendLoginCode(requestToken: string, id: LoginId): Promise<{ kind: 'sent'; sentTo: string } | Failed> {
  const r = await call(`device-approvals/${encodeURIComponent(requestToken)}/send-code`, {});
  if (r.ok) return { kind: 'sent', sentTo: String(r.data?.sentTo ?? '') };
  if (!oldServer(r)) return problem(r);
  if (!id.email && !id.phoneNumber) return failed('no_address');
  const old = id.email
    ? await call('send-otp', { email: id.email, forceOTP: true })
    : await call('send-phone-otp', { phoneNumber: id.phoneNumber, forceOTP: true });
  if (!old.ok) return problem(old);
  return old.data?.phoneOtpServiceOff ? failed('phone_off') : { kind: 'sent', sentTo: maskSentTo(id) };
}

export async function verifyLoginCode(dispatch: AppDispatch, requestToken: string, id: LoginId, otp: string): Promise<LoginResult> {
  let r = await call(`device-approvals/${encodeURIComponent(requestToken)}/verify-code`, { otp });
  if (oldServer(r) && (id.email || id.phoneNumber)) {
    r = id.email ? await call('verify-otp', { email: id.email, otp }) : await call('verify-phone-otp', { phoneNumber: id.phoneNumber, otp });
    if (r.status === 400) return failed('code_wrong');
  }
  return r.ok ? finish(dispatch, r, labelOf(id)) : problem(r);
}

export function maskSentTo(id: LoginId): string {
  if (id.email) {
    const [name, domain] = id.email.split('@');
    return `${name.slice(0, 2)}***@${domain}`;
  }
  return id.phoneNumber ? `${id.phoneNumber.slice(0, 4)}•••••${id.phoneNumber.slice(-2)}` : '';
}

export async function sendResetCode(id: LoginId): Promise<{ kind: 'sent' } | Failed> {
  const r = await call('forgot-password', id);
  return r.ok ? { kind: 'sent' } : problem(r);
}

export async function resetPassword(id: LoginId, otp: string, newPassword: string): Promise<{ kind: 'done' } | Failed> {
  const r = await call('reset-password', { ...id, otp, newPassword });
  if (r.ok) return { kind: 'done' };
  return r.status === 400 ? failed('code_wrong') : problem(r);
}

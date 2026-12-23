import { API_BASE_URL } from '../../config/env';

/**
 * Shared HTTP helper for HopeChat 2.0 adapters. Never throws. Reports whether the
 * endpoint exists yet (404/501/network failure = `unavailable`) so each adapter can
 * fall back to sample data (dev) or its empty state (release).
 */

export type V2Reply = {
  /** 2xx */
  ok: boolean;
  status: number;
  /** Endpoint missing (404/501) or the network failed: use the fallback. */
  unavailable: boolean;
  /** `responseObject` of a 2xx reply, else null. */
  data: any;
  /** `responseObject` of a failed reply (carries `code`, `mutedUntil`, `retryAfterSeconds`). */
  errorBody: any;
  message: string;
};

export type V2Failure =
  | { ok: false; reason: 'unavailable' }
  | { ok: false; reason: 'forbidden'; message?: string }
  | { ok: false; reason: 'limit' }
  | { ok: false; reason: 'denied' }
  | { ok: false; reason: 'muted'; mutedUntil: number | null }
  | { ok: false; reason: 'announcement_only' }
  | { ok: false; reason: 'slow_mode'; retryAfterSeconds: number }
  | { ok: false; reason: 'error'; message?: string };

function authToken(): string | null {
  try {
    const t = (require('../../redux/store') as { store: { getState: () => { auth?: { token?: string | null } } } }).store.getState().auth?.token;
    return t ? String(t).replace(/^Bearer\s+/i, '').trim() : null;
  } catch {
    return null;
  }
}

export const enc = encodeURIComponent;

export async function v2Request(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<V2Reply> {
  const down: V2Reply = { ok: false, status: 0, unavailable: true, data: null, errorBody: null, message: '' };
  const token = authToken();
  if (!token) return down;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const json = await res.json().catch(() => null);
    const obj = json?.responseObject ?? json?.data ?? null;
    return {
      ok: res.ok,
      status: res.status,
      unavailable: res.status === 404 || res.status === 501,
      data: res.ok ? obj : null,
      errorBody: res.ok ? null : obj,
      message: String(json?.message ?? ''),
    };
  } catch {
    return down;
  } finally {
    clearTimeout(timer);
  }
}

const ts = (v: unknown): number | null => {
  if (v == null) return null;
  const n = new Date(String(v)).getTime();
  return Number.isFinite(n) ? n : null;
};
/** Backend "forever" mute is year 9999. */
export const mutedUntilMs = (v: unknown): number | null => {
  const n = ts(v);
  return n != null && n >= Date.UTC(9000, 0, 1) ? Infinity : n;
};

/** Map a failed reply to a friendly result. Pure. */
export function mapFailure(r: Pick<V2Reply, 'status' | 'unavailable' | 'errorBody' | 'message'>): V2Failure {
  if (r.unavailable) return { ok: false, reason: 'unavailable' };
  const code = r.errorBody?.code;
  if (r.status === 409 && code === 'PIN_LIMIT') return { ok: false, reason: 'limit' };
  if (r.status === 403 && code === 'PIN_DENIED') return { ok: false, reason: 'denied' };
  if (r.status === 403 && code === 'MUTED') return { ok: false, reason: 'muted', mutedUntil: mutedUntilMs(r.errorBody?.mutedUntil) };
  if (r.status === 403 && code === 'ANNOUNCEMENT_ONLY') return { ok: false, reason: 'announcement_only' };
  if (r.status === 429) {
    const s = Number(r.errorBody?.retryAfterSeconds);
    return { ok: false, reason: 'slow_mode', retryAfterSeconds: Number.isFinite(s) && s > 0 ? s : 1 };
  }
  if (r.status === 403) return { ok: false, reason: 'forbidden', message: r.message };
  return { ok: false, reason: 'error', message: r.message };
}

/** The 429 for starting too many message requests. Its server message is shown as it is, not as slow mode. */
export const isRequestLimit = (body: any): boolean => body?.code === 'MESSAGE_REQUEST_LIMIT';

/** Friendly copy for a send refusal (status + response body), or null if it is not one of ours. */
export function sendRefusalCopy(status: number, body: any): string | null {
  if (isRequestLimit(body)) return null;
  const f = mapFailure({ status, unavailable: false, errorBody: body, message: '' });
  if (f.reason === 'muted') {
    if (f.mutedUntil == null || f.mutedUntil === Infinity) return "You're muted in this group";
    return `You're muted until ${new Date(f.mutedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  }
  if (f.reason === 'announcement_only') return 'Only admins can send messages here';
  if (f.reason === 'slow_mode') return `Slow mode: wait ${f.retryAfterSeconds} second${f.retryAfterSeconds === 1 ? '' : 's'}`;
  return null;
}

/** Seconds a slow-mode refusal asks the sender to wait, else 0. */
export function slowModeWait(status: number, body: any): number {
  if (isRequestLimit(body)) return 0;
  const f = mapFailure({ status, unavailable: false, errorBody: body, message: '' });
  return f.reason === 'slow_mode' ? f.retryAfterSeconds : 0;
}

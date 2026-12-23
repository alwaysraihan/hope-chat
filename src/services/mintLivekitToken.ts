import { API_BASE_URL } from '../config/env';

export type MintLiveKitTokenOk = {
  url: string;
  token: string;
  ttlSeconds?: number;
  room?: string;
};

export type MintLiveKitTokenParams = {
  baseUrl: string;
  room: string;
  identity?: string;
  name?: string;
  ttlSeconds?: number;
  signal?: AbortSignal;
};

/** The server knows this person and says they are not in this call: never retried elsewhere. */
export const CALL_NOT_ALLOWED = 'not_in_call';

/**
 * A token from our own backend, which checks that the signed-in person belongs to this call.
 * Null when that route cannot answer (an older backend, no network): use the old service then.
 */
export async function fetchCallToken(room: string, apiToken: string, signal?: AbortSignal): Promise<MintLiveKitTokenOk | null> {
  const ac = new AbortController();
  const stop = () => ac.abort();
  signal?.addEventListener?.('abort', stop);
  const timer = setTimeout(stop, 6000);
  try {
    const res = await fetch(`${API_BASE_URL}/api/v2/calls/token`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: /^bearer /i.test(apiToken) ? apiToken : `Bearer ${apiToken}`,
      },
      body: JSON.stringify({ room }),
      signal: ac.signal,
    });
    if (res.status === 403) throw new Error(CALL_NOT_ALLOWED);
    const t = res.ok ? (await res.json())?.responseObject : null;
    return typeof t?.token === 'string' && String(t.url).startsWith('ws')
      ? { url: t.url, token: t.token, ttlSeconds: t.ttlSeconds, room }
      : null;
  } catch (e) {
    if (e instanceof Error && e.message === CALL_NOT_ALLOWED) throw e;
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', stop);
  }
}

/**
 * The old token service, which does not know who is asking. Only until every app uses fetchCallToken;
 * then the service is closed and this goes.
 */
export async function mintLiveKitToken({
  baseUrl,
  room,
  identity,
  name,
  ttlSeconds = 3600,
  signal,
}: MintLiveKitTokenParams): Promise<MintLiveKitTokenOk> {
  const trimmed = baseUrl.replace(/\/+$/, '');
  const url = `${trimmed}/v1/livekit/token`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        room,
        identity,
        name,
        ttlSeconds,
      }),
      signal,
    });
  } catch (e) {
    const net =
      e instanceof TypeError ? e.message : 'network_unreachable';
    throw new Error(`network: ${net}`);
  }

  const body = (await res.json().catch(() => null)) as
    | { ok?: boolean; token?: unknown; url?: unknown; ttlSeconds?: number; room?: string; error?: string }
    | null;

  const token = typeof body?.token === 'string' ? body.token : '';
  const wsUrl = typeof body?.url === 'string' ? body.url : '';

  if (!res.ok || !body?.ok || !token.length || !wsUrl.startsWith('ws')) {
    const errMsg =
      typeof body?.error === 'string' && body.error.length > 0
        ? body.error
        : 'token_mint_failed';
    throw new Error(errMsg);
  }

  return {
    url: wsUrl,
    token,
    ttlSeconds: typeof body?.ttlSeconds === 'number' ? body.ttlSeconds : undefined,
    room: typeof body?.room === 'string' ? body.room : undefined,
  };
}

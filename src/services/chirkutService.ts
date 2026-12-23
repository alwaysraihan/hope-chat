/**
 * চিরকুট (Chirkut) inbox: short notes people sent you (or a page you manage), anonymous unless the sender showed their
 * name. Written in Hopenity; read here. Server: /api/v1/chirkut.
 */
import { API_BASE_URL } from '../config/env';

export type ChirkutTheme = 'paper' | 'rose' | 'sky' | 'mint' | 'night' | 'kraft';

export type Chirkut = {
  id: number;
  body: string;
  theme: ChirkutTheme;
  /** Writing style the sender picked: hand / round / print. */
  font?: string;
  /** The greeting line the sender wrote ("প্রিয় …,"); '' = removed; null = older note (none shown here). */
  greeting?: string | null;
  /** Data theme (paper image etc.) and the cover it came in; null for the built-in looks. */
  themeStyle?: import('../components/chirkut/ChirkutPaper').ChithiThemeStyle | null;
  coverStyle?: import('../components/chirkut/ChirkutPaper').ChithiThemeStyle | null;
  anonymous: boolean;
  read: boolean;
  createdAt: string;
  pageId: number | null;
  sender: { userKey: string | null; name: string; username: string | null; image: string | null; verified: boolean } | null;
  /** A real gift that came with the note (paid by the sender). Accept it with a delivery address, or decline it. */
  gift: ChirkutGift | null;
  /** True only when it was sent from the app by a signed-in person (older servers omit it: no Reply). */
  canReply?: boolean;
  /** Set when this note is itself a reply to a Chithi you sent; the excerpt is YOUR original text. */
  replyTo?: { id: number; excerpt: string } | null;
};

/** A Chithi you sent, as you see it. */
export type SentChirkut = Chirkut & {
  /** Who it went to; null when you answered someone who hid their name. */
  to: { name: string; username: string | null; image: string | null; verified: boolean; isPage: boolean } | null;
  /** The newest answer to it, in your own inbox. */
  reply: { id: number; read: boolean } | null;
};

export type ChirkutGiftStatus = 'AWAITING_ACCEPT' | 'ACCEPTED' | 'SHIPPED' | 'DELIVERED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED' | string;
export type ChirkutGift = {
  ref: string;
  item: { name: string; nameBn: string; image: string | null; price: number; kind: string } | null;
  amount: number;
  status: ChirkutGiftStatus;
  refund: string;
  acceptBy: string | null;
};
export type ChirkutAddress = { name: string; phone: string; address: string; area: string; city: string; postcode?: string; note?: string };

const BASE = `${API_BASE_URL}/api/v1/chirkut`;
const headers = (token: string) => ({ 'Content-Type': 'application/json', Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` });
const pageQs = (pageId?: string | number | null) => (pageId != null && String(pageId) ? `pageId=${encodeURIComponent(String(pageId))}` : '');

async function call<T>(url: string, token: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: headers(token) });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) throw new Error(json?.message || 'Something went wrong.');
  return json?.responseObject as T;
}

export const fetchChirkutInbox = (token: string, opts: { pageId?: string | number | null; cursor?: number | null; limit?: number } = {}) => {
  const q = [pageQs(opts.pageId), opts.cursor ? `cursor=${opts.cursor}` : '', `limit=${opts.limit ?? 20}`].filter(Boolean).join('&');
  return call<{ items: Chirkut[]; nextCursor: number | null; unread: number }>(`${BASE}/inbox?${q}`, token);
};
/** Chithi you sent. Never throws; `unavailable` = the server does not have this list yet. */
export async function fetchSentChirkut(
  token: string,
  cursor: number | null,
): Promise<{ ok: true; items: SentChirkut[]; nextCursor: number | null } | { ok: false; unavailable: boolean }> {
  try {
    const res = await fetch(`${BASE}/sent?limit=20${cursor ? `&cursor=${cursor}` : ''}`, { headers: headers(token) });
    const box = (await res.json().catch(() => null))?.responseObject;
    if (!res.ok || !Array.isArray(box?.items)) return { ok: false, unavailable: res.status === 404 };
    return { ok: true, items: box.items, nextCursor: box.nextCursor ?? null };
  } catch {
    return { ok: false, unavailable: false };
  }
}

/** One Chithi you sent, by its id (the Sent list is newest first, so it is the first one below id + 1). Null = gone. */
export async function fetchSentById(token: string, id: number): Promise<SentChirkut | null> {
  const page = await fetchSentChirkut(token, id + 1);
  if (!page.ok) throw new Error('Could not open it. Check your connection and try again.');
  return page.items.find((n) => n.id === id) ?? null;
}

/** "To Karim", or that you answered someone who hid their name. */
export const sentTo = (n: SentChirkut, lang: 'bn' | 'en'): string => {
  if (n.to) return lang === 'en' ? `${n.replyTo ? 'Reply to' : 'To'} ${n.to.name}` : `${n.to.name}-কে${n.replyTo ? ' উত্তর' : ''}`;
  if (n.replyTo) return lang === 'en' ? 'Reply to Someone' : 'অচেনা মানুষকে উত্তর';
  return lang === 'en' ? 'Sent' : 'পাঠানো';
};
export const openChirkut = (token: string, id: number) => call<Chirkut>(`${BASE}/${id}`, token);
export const deleteChirkut = (token: string, id: number) => call<{ id: number }>(`${BASE}/${id}`, token, { method: 'DELETE' });
export const reportChirkut = (token: string, id: number, reason?: string) =>
  call<{ id: number }>(`${BASE}/${id}/report`, token, { method: 'POST', body: JSON.stringify({ reason: reason ?? '' }) });
export const blockChirkutSender = (token: string, id: number) => call<{ id: number }>(`${BASE}/${id}/block`, token, { method: 'POST' });
export const fetchChirkutSettings = (token: string, pageId?: string | number | null) =>
  call<{ enabled: boolean; allowAnonymous: boolean; link: string | null }>(`${BASE}/settings${pageQs(pageId) ? `?${pageQs(pageId)}` : ''}`, token);
export const acceptChirkutGift = (token: string, id: number, address: ChirkutAddress) =>
  call<{ status: string }>(`${BASE}/${id}/gift/accept`, token, { method: 'POST', body: JSON.stringify({ address }) });
export const declineChirkutGift = (token: string, id: number) => call<{ status: string }>(`${BASE}/${id}/gift/decline`, token, { method: 'POST' });

export type ChirkutReplyInput = { body: string; anonymous: boolean; theme?: string; font?: string; greeting?: string };
export type ChirkutReplyFailure = 'unavailable' | 'limit' | 'no_reply' | 'words' | 'error';
export type ChirkutReplyResult = { ok: true; anonymous: boolean } | { ok: false; reason: ChirkutReplyFailure; message: string };

/**
 * Replies to a Chithi. Never throws: the result says what happened. A 404 means the server does not have
 * replies yet (an older deploy) or the note is gone; it is never shown as success.
 */
export async function replyToChirkut(token: string, id: number, input: ChirkutReplyInput): Promise<ChirkutReplyResult> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/${id}/reply`, { method: 'POST', headers: headers(token), body: JSON.stringify(input) });
  } catch {
    return { ok: false, reason: 'error', message: 'Could not reach the server. Check your connection and try again.' };
  }
  const json: any = await res.json().catch(() => null);
  if (res.status === 201 || (res.ok && json?.responseObject?.sent === true)) {
    return { ok: true, anonymous: json?.responseObject?.anonymous ?? input.anonymous };
  }
  const message: string = (typeof json?.message === 'string' && json.message) || (typeof json?.responseObject?.message === 'string' && json.responseObject.message) || 'Could not send the reply.';
  const code = String(json?.responseObject?.reason ?? json?.reason ?? '');
  if (res.status === 404) return { ok: false, reason: 'unavailable', message };
  if (res.status === 429 || code === 'LIMIT') return { ok: false, reason: 'limit', message };
  if (res.status === 400 && code === 'NO_REPLY') return { ok: false, reason: 'no_reply', message };
  if (res.status === 400 && code === 'WORDS') return { ok: false, reason: 'words', message };
  return { ok: false, reason: 'error', message };
}

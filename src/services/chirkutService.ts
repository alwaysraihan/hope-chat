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
  anonymous: boolean;
  read: boolean;
  createdAt: string;
  pageId: number | null;
  sender: { userKey: string | null; name: string; username: string | null; image: string | null; verified: boolean } | null;
};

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
export const openChirkut = (token: string, id: number) => call<Chirkut>(`${BASE}/${id}`, token);
export const deleteChirkut = (token: string, id: number) => call<{ id: number }>(`${BASE}/${id}`, token, { method: 'DELETE' });
export const reportChirkut = (token: string, id: number, reason?: string) =>
  call<{ id: number }>(`${BASE}/${id}/report`, token, { method: 'POST', body: JSON.stringify({ reason: reason ?? '' }) });
export const blockChirkutSender = (token: string, id: number) => call<{ id: number }>(`${BASE}/${id}/block`, token, { method: 'POST' });
export const fetchChirkutSettings = (token: string, pageId?: string | number | null) =>
  call<{ enabled: boolean; allowAnonymous: boolean; link: string | null }>(`${BASE}/settings${pageQs(pageId) ? `?${pageQs(pageId)}` : ''}`, token);

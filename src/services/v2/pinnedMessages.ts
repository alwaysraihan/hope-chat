import { V2_MOCKS_ENABLED } from './mockFlag';
import { enc, mapFailure, v2Request, type V2Reply } from './v2Http';
/** Adapter for message pins (backend guide section 12). Not the chat-list pin. */

export type PinScope = 'EVERYONE' | 'SELF';
export type PinDuration = '24h' | '7d' | 'forever';
export const PIN_CAP = 5;
export const PIN_DURATIONS: { id: PinDuration; label: string; ms: number | null }[] = [
  { id: '24h', label: '24 hours', ms: 24 * 3600e3 },
  { id: '7d', label: '7 days', ms: 7 * 24 * 3600e3 },
  { id: 'forever', label: 'Forever', ms: null },
];
export type Pin = {
  messageId: string; text: string; senderName: string; pinnedByName: string; pinnedById?: string;
  scope: PinScope; expiresAt: number | null; createdAt: number;
};
export type PinFailure = 'unavailable' | 'denied' | 'limit' | 'offline' | 'blocked' | 'deleted' | 'not_found' | 'failed';
export type PinResult = { ok: true } | { ok: false; reason: PinFailure };

/** The server answered and knows the route: this 404 is about the chat or message. */
const isMissing = (r: V2Reply) => r.status === 404 && /(chat|message) not found/i.test(r.message);
/** Sample data (dev only) stands in for a missing endpoint, never for a real refusal. */
const mockable = (r: V2Reply) => V2_MOCKS_ENABLED && r.unavailable && !isMissing(r);

function pinFailure(r: V2Reply): PinFailure {
  if (r.status === 0) return 'offline';
  if (isMissing(r)) return 'not_found';
  if (r.unavailable) return 'unavailable';
  const reason = mapFailure(r).reason;
  if (reason === 'limit' || reason === 'denied') return reason;
  if (r.status === 403) return /blocked/i.test(r.message) ? 'blocked' : 'denied';
  if (r.status === 400 && /deleted/i.test(r.message)) return 'deleted';
  return 'failed';
}

/** What to tell the person when pinning fails ('limit' opens its own sheet). */
export function pinFailureCopy(reason: PinFailure): string {
  switch (reason) {
    case 'denied': return 'Only admins can pin here';
    case 'limit': return 'You have 5 pins already';
    case 'offline': return "Couldn't reach the server. Check your connection and try again";
    case 'blocked': return "You can't pin in a blocked conversation";
    case 'deleted': return "This message was deleted, so it can't be pinned";
    case 'not_found': return "Couldn't find this message on the server";
    case 'unavailable': return 'Pinning is not available yet';
    default: return "Couldn't pin the message. Try again";
  }
}

/** Pure: drop expired, newest first. */
export function activePins(pins: Pin[], now = Date.now()): Pin[] {
  return pins.filter(p => p.expiresAt == null || p.expiresAt > now).sort((a, b) => b.createdAt - a.createdAt);
}
export function expiryLabel(expiresAt: number | null, now = Date.now()): string {
  if (expiresAt == null) return 'forever';
  const h = Math.max(1, Math.ceil((expiresAt - now) / 3600e3));
  return h < 24 ? `expires in ${h} hour${h === 1 ? '' : 's'}` : `expires in ${Math.ceil(h / 24)} days`;
}
export function scopeLabel(p: Pick<Pin, 'scope'>): string {
  return p.scope === 'SELF' ? 'Only you' : 'For everyone';
}
/** Which pin does the next banner tap show? Cycles. */
export function nextPinIndex(i: number, count: number): number {
  return count <= 1 ? 0 : (i + 1) % count;
}

const mem: Record<string, Pin[]> = {};

/** The server stores only ciphertext, so its pin preview is decrypted here.
 *  Never show raw ciphertext: fall back to a neutral label. */
const CIPHER_RE = /^HC(G?1|2):/;
export function pinPreviewText(preview: string, chatId: string, messageId: string, peerUserId?: string): string {
  if (!CIPHER_RE.test(preview)) return preview;
  // Lazy: only ciphertext needs the key store (keeps this module light to load).
  const { decryptNotificationBody } = require('../notifications/decryptNotificationBody') as typeof import('../notifications/decryptNotificationBody');
  const out = decryptNotificationBody({ cipher: preview, chatId, messageId, sender_user_id: peerUserId ?? '' });
  return out && !CIPHER_RE.test(out) ? out : 'Message';
}
const chatPath = (chatId: string) => `/api/v2/chats/${enc(chatId)}`;
/** v1 1:1 chats share ids with v2 threads, so the server must be told which one. */
const scopeQuery = (v1?: boolean) => (v1 ? '?scope=v1' : '');
const memKey = (chatId: string, v1?: boolean) => (v1 ? `v1:${chatId}` : chatId);

// GET /api/v2/chats/:chatId/pins -> [{ messageId, pinnedById, scope, expiresAt, createdAt, preview }]
export type PinsResult = { ok: true; pins: Pin[] } | { ok: false };
/** Like getPins but tells "failed to load" apart from "no pins". */
export async function fetchPins(chatId: string, peerUserId?: string, v1?: boolean): Promise<PinsResult> {
  const r = await v2Request('GET', `${chatPath(chatId)}/pins${scopeQuery(v1)}`);
  if (r.ok && Array.isArray(r.data)) {
    return { ok: true, pins: activePins(r.data.map((p: any): Pin => ({
      messageId: String(p.messageId),
      text: pinPreviewText(String(p.preview ?? ''), chatId, String(p.messageId), peerUserId),
      senderName: String(p.senderName ?? ''),
      pinnedByName: String(p.pinnedByName ?? ''),
      pinnedById: p.pinnedById ? String(p.pinnedById) : undefined,
      scope: p.scope === 'SELF' ? 'SELF' : 'EVERYONE',
      expiresAt: p.expiresAt ? new Date(p.expiresAt).getTime() : null,
      createdAt: p.createdAt ? new Date(p.createdAt).getTime() : Date.now(),
    }))) };
  }
  if (mockable(r)) return { ok: true, pins: activePins(mem[memKey(chatId, v1)] ?? []) };
  return { ok: false };
}
/** Pins for places that only need a best-effort list (badges, sheets). A failure reads as none. */
export async function getPins(chatId: string, peerUserId?: string, v1?: boolean): Promise<Pin[]> {
  const r = await fetchPins(chatId, peerUserId, v1);
  return r.ok ? r.pins : [];
}

// POST /api/v2/chats/:chatId/messages/:mid/pin { scope, duration, replaceOldest } (409 PIN_LIMIT, 403 PIN_DENIED)
export async function pinMessage(
  chatId: string,
  msg: { messageId: string; text: string; senderName: string },
  opts: { scope: PinScope; duration: PinDuration; replaceOldest?: boolean; pinnedByName?: string; canPin?: boolean; v1?: boolean },
): Promise<PinResult> {
  if (opts.canPin === false) return { ok: false, reason: 'denied' };
  const r = await v2Request('POST', `${chatPath(chatId)}/messages/${enc(msg.messageId)}/pin${scopeQuery(opts.v1)}`, {
    scope: opts.scope, duration: opts.duration, replaceOldest: opts.replaceOldest === true,
  });
  if (r.ok) return { ok: true };
  if (!mockable(r)) return { ok: false, reason: pinFailure(r) };
  const key = memKey(chatId, opts.v1);
  let list = activePins(mem[key] ?? []);
  const everyone = list.filter(p => p.scope === 'EVERYONE').length;
  if (opts.scope === 'EVERYONE' && everyone >= PIN_CAP) {
    if (!opts.replaceOldest) return { ok: false, reason: 'limit' };
    const oldest = [...list].filter(p => p.scope === 'EVERYONE').pop();
    list = list.filter(p => p !== oldest);
  }
  const ms = PIN_DURATIONS.find(d => d.id === opts.duration)?.ms ?? null;
  list.unshift({ ...msg, pinnedByName: opts.pinnedByName ?? 'You', scope: opts.scope, expiresAt: ms == null ? null : Date.now() + ms, createdAt: Date.now() });
  mem[key] = list;
  return { ok: true };
}

// DELETE /api/v2/chats/:chatId/messages/:mid/pin
export async function unpinMessage(chatId: string, messageId: string, v1?: boolean): Promise<boolean> {
  const r = await v2Request('DELETE', `${chatPath(chatId)}/messages/${enc(messageId)}/pin${scopeQuery(v1)}`);
  if (r.ok) return true;
  if (!mockable(r)) return false;
  const key = memKey(chatId, v1);
  mem[key] = (mem[key] ?? []).filter(p => p.messageId !== messageId);
  return true;
}
// DELETE /api/v2/chats/:chatId/pins
export async function unpinAll(chatId: string, v1?: boolean): Promise<boolean> {
  const r = await v2Request('DELETE', `${chatPath(chatId)}/pins${scopeQuery(v1)}`);
  if (r.ok) return true;
  if (!mockable(r)) return false;
  mem[memKey(chatId, v1)] = [];
  return true;
}

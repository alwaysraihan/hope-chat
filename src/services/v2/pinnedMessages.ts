import { V2_MOCKS_ENABLED } from './mockFlag';
import { enc, mapFailure, v2Request } from './v2Http';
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
  messageId: string; text: string; senderName: string; pinnedByName: string;
  scope: PinScope; expiresAt: number | null; createdAt: number;
};
export type PinResult = { ok: true } | { ok: false; reason: 'unavailable' | 'denied' | 'limit' };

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

// GET /api/v2/chats/:chatId/pins -> [{ messageId, pinnedById, scope, expiresAt, createdAt, preview }]
export type PinsResult = { ok: true; pins: Pin[] } | { ok: false };
/** Like getPins but tells "failed to load" apart from "no pins". */
export async function fetchPins(chatId: string, peerUserId?: string): Promise<PinsResult> {
  const r = await v2Request('GET', `${chatPath(chatId)}/pins`);
  if (r.ok && Array.isArray(r.data)) {
    return { ok: true, pins: activePins(r.data.map((p: any): Pin => ({
      messageId: String(p.messageId),
      text: pinPreviewText(String(p.preview ?? ''), chatId, String(p.messageId), peerUserId),
      senderName: String(p.senderName ?? ''),
      pinnedByName: String(p.pinnedByName ?? ''),
      scope: p.scope === 'SELF' ? 'SELF' : 'EVERYONE',
      expiresAt: p.expiresAt ? new Date(p.expiresAt).getTime() : null,
      createdAt: p.createdAt ? new Date(p.createdAt).getTime() : Date.now(),
    }))) };
  }
  if (r.unavailable && V2_MOCKS_ENABLED) return { ok: true, pins: activePins(mem[chatId] ?? []) };
  return { ok: false };
}
/** Pins for places that only need a best-effort list (badges, sheets). A failure reads as none. */
export async function getPins(chatId: string, peerUserId?: string): Promise<Pin[]> {
  const r = await fetchPins(chatId, peerUserId);
  return r.ok ? r.pins : [];
}

// POST /api/v2/chats/:chatId/messages/:mid/pin { scope, duration, replaceOldest } (409 PIN_LIMIT, 403 PIN_DENIED)
export async function pinMessage(
  chatId: string,
  msg: { messageId: string; text: string; senderName: string },
  opts: { scope: PinScope; duration: PinDuration; replaceOldest?: boolean; pinnedByName?: string; canPin?: boolean },
): Promise<PinResult> {
  if (opts.canPin === false) return { ok: false, reason: 'denied' };
  const r = await v2Request('POST', `${chatPath(chatId)}/messages/${enc(msg.messageId)}/pin`, {
    scope: opts.scope, duration: opts.duration, replaceOldest: opts.replaceOldest === true,
  });
  if (r.ok) return { ok: true };
  if (!r.unavailable) {
    const f = mapFailure(r);
    return f.reason === 'limit' || f.reason === 'denied' ? f : f.reason === 'forbidden' ? { ok: false, reason: 'denied' } : { ok: false, reason: 'unavailable' };
  }
  if (!V2_MOCKS_ENABLED) return { ok: false, reason: 'unavailable' };
  let list = activePins(mem[chatId] ?? []);
  const everyone = list.filter(p => p.scope === 'EVERYONE').length;
  if (opts.scope === 'EVERYONE' && everyone >= PIN_CAP) {
    if (!opts.replaceOldest) return { ok: false, reason: 'limit' };
    const oldest = [...list].filter(p => p.scope === 'EVERYONE').pop();
    list = list.filter(p => p !== oldest);
  }
  const ms = PIN_DURATIONS.find(d => d.id === opts.duration)?.ms ?? null;
  list.unshift({ ...msg, pinnedByName: opts.pinnedByName ?? 'You', scope: opts.scope, expiresAt: ms == null ? null : Date.now() + ms, createdAt: Date.now() });
  mem[chatId] = list;
  return { ok: true };
}

// DELETE /api/v2/chats/:chatId/messages/:mid/pin
export async function unpinMessage(chatId: string, messageId: string): Promise<boolean> {
  const r = await v2Request('DELETE', `${chatPath(chatId)}/messages/${enc(messageId)}/pin`);
  if (r.ok) return true;
  if (!r.unavailable || !V2_MOCKS_ENABLED) return false;
  mem[chatId] = (mem[chatId] ?? []).filter(p => p.messageId !== messageId);
  return true;
}
// DELETE /api/v2/chats/:chatId/pins
export async function unpinAll(chatId: string): Promise<boolean> {
  const r = await v2Request('DELETE', `${chatPath(chatId)}/pins`);
  if (r.ok) return true;
  if (!r.unavailable || !V2_MOCKS_ENABLED) return false;
  mem[chatId] = [];
  return true;
}

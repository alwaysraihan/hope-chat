import { V2_MOCKS_ENABLED } from './mockFlag';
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
// MOCK(backend): GET /api/v2/chats/:chatId/pins
export async function getPins(chatId: string): Promise<Pin[]> {
  return V2_MOCKS_ENABLED ? activePins(mem[chatId] ?? []) : [];
}
// MOCK(backend): POST /api/v2/chats/:chatId/messages/:mid/pin { scope, duration } (409 PIN_LIMIT, 403 denied)
export async function pinMessage(
  chatId: string,
  msg: { messageId: string; text: string; senderName: string },
  opts: { scope: PinScope; duration: PinDuration; replaceOldest?: boolean; pinnedByName?: string; canPin?: boolean },
): Promise<PinResult> {
  if (!V2_MOCKS_ENABLED) return { ok: false, reason: 'unavailable' };
  if (opts.canPin === false) return { ok: false, reason: 'denied' };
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
// MOCK(backend): DELETE /api/v2/chats/:chatId/messages/:mid/pin
export async function unpinMessage(chatId: string, messageId: string): Promise<boolean> {
  if (!V2_MOCKS_ENABLED) return false;
  mem[chatId] = (mem[chatId] ?? []).filter(p => p.messageId !== messageId);
  return true;
}
// MOCK(backend): DELETE /api/v2/chats/:chatId/pins
export async function unpinAll(chatId: string): Promise<boolean> {
  if (!V2_MOCKS_ENABLED) return false;
  mem[chatId] = [];
  return true;
}

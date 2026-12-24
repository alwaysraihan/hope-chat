import { V2_MOCKS_ENABLED } from './mockFlag';
import { v2Request } from './v2Http';

/**
 * Adapter for the Calls tab. Today a call only exists as a "call_log" message
 * inside its own chat (callLogPersist.ts), so there is no list across chats.
 * The screen reads ONLY from here.
 */
export type CallKind = 'audio' | 'video';
export type CallDirection = 'incoming' | 'outgoing';

export type CallRecord = {
  id: string;
  conversationId: string;
  peerUserId?: string;
  name: string;
  avatarUrl?: string | null;
  kind: CallKind;
  direction: CallDirection;
  /** A missed call is one you did not answer (incoming only). */
  missed: boolean;
  startedAt: number;
  durationSec?: number;
  /** Server word for a call that did not happen: missed, declined, no_answer, cancelled. */
  status?: string;
};

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/** Server call row -> CallRecord (guide section 10). Accepts both spellings of direction and status. Pure. */
export function mapCallItem(x: any): CallRecord | null {
  if (!x || x.id == null) return null;
  const startedAt = new Date(String(x.startedAt)).getTime();
  const direction: CallDirection = /^in/i.test(String(x.direction)) ? 'incoming' : 'outgoing';
  const status = String(x.status ?? '').toLowerCase();
  const durationSec = Number(x.durationSec);
  return {
    id: String(x.id),
    conversationId: String(x.conversationId ?? ''),
    peerUserId: x.peerUserId != null ? String(x.peerUserId) : undefined,
    name: String(x.peer?.name ?? x.name ?? 'Unknown'),
    avatarUrl: x.peer?.avatarUrl ?? null,
    kind: x.kind === 'video' ? 'video' : 'audio',
    direction,
    // A missed call is one you did not answer (incoming only).
    missed: direction === 'incoming' && (x.missed === true || status === 'missed' || status === 'no_answer'),
    startedAt: Number.isFinite(startedAt) ? startedAt : 0,
    durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : undefined,
    ...(status && status !== 'completed' ? { status } : null),
  };
}

const MAX_PAGES = 3;
// GET /api/v2/calls?filter=all|missed&cursor= -> { items, nextCursor }. Reads up to MAX_PAGES pages.
// Rejects when the first page cannot be loaded (callers show an error state, never the empty one).
export async function fetchCallHistory(now: number = Date.now()): Promise<CallRecord[]> {
  const out: CallRecord[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < MAX_PAGES; i++) {
    const r = await v2Request('GET', `/api/v2/calls?filter=all${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    if (!r.ok) {
      if (i === 0 && r.unavailable && V2_MOCKS_ENABLED) return sampleCalls(now);
      // A later page failing keeps what we have; a first-page failure is a failed load, not "no calls".
      if (i === 0) throw new Error('call history failed to load');
      break;
    }
    const items = Array.isArray(r.data?.items) ? r.data.items : Array.isArray(r.data) ? r.data : [];
    for (const it of items) { const m = mapCallItem(it); if (m) out.push(m); }
    cursor = r.data?.nextCursor ? String(r.data.nextCursor) : null;
    if (!cursor) break;
  }
  return out;
}

function sampleCalls(now: number): CallRecord[] {
  return [
    { id: 'c1', conversationId: 'sample-1', name: 'Tanvir Ahmed', kind: 'audio', direction: 'incoming', missed: true, startedAt: now - 2 * HOUR },
    { id: 'c2', conversationId: 'sample-2', name: 'Ammu', kind: 'audio', direction: 'outgoing', missed: false, startedAt: now - 3 * HOUR, durationSec: 412 },
    { id: 'c3', conversationId: 'sample-3', name: 'Sadia Islam', kind: 'video', direction: 'outgoing', missed: false, startedAt: now - 1 * DAY, durationSec: 252 },
    { id: 'c4', conversationId: 'sample-4', name: 'Dr. Farhana Kabir', kind: 'video', direction: 'incoming', missed: false, startedAt: now - 4 * DAY, durationSec: 900 },
    { id: 'c5', conversationId: 'sample-5', name: 'Rafi Hasan', kind: 'audio', direction: 'incoming', missed: true, startedAt: now - 5 * DAY },
  ];
}

export type CallFilter = 'all' | 'missed';

/** Newest first, optionally only missed. Does not mutate the input. */
export function sortAndFilterCalls(calls: CallRecord[], filter: CallFilter): CallRecord[] {
  return calls
    .filter(c => (filter === 'missed' ? c.missed : true))
    .slice()
    .sort((a, b) => b.startedAt - a.startedAt);
}

/** "Missed", "Incoming" or "Outgoing", with " · video" for video calls. */
export function callSummary(c: Pick<CallRecord, 'missed' | 'direction' | 'kind'>): string {
  const base = c.missed ? 'Missed' : c.direction === 'incoming' ? 'Incoming' : 'Outgoing';
  return c.kind === 'video' ? `${base} · video` : base;
}

/** Hours today, "Yesterday", weekday within a week, otherwise a short date. */
export function formatCallWhen(startedAt: number, now: number = Date.now()): string {
  const d = new Date(startedAt);
  const n = new Date(now);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(n) - startOf(d)) / DAY);
  if (days <= 0) {
    const mins = Math.max(0, Math.floor((now - startedAt) / 60_000));
    if (mins < 60) return mins < 1 ? 'Now' : `${mins}m`;
    if (mins < 12 * 60) return `${Math.floor(mins / 60)}h`;
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  if (days === 1) return 'Yesterday';
  if (days < 7) return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

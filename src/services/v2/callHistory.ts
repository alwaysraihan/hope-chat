import { V2_MOCKS_ENABLED } from './mockFlag';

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
};

const HOUR = 3600_000;
const DAY = 24 * HOUR;

// MOCK(backend): GET /api/v2/calls?filter=all|missed&cursor= -> { items: [{ id, conversationId, peerUserId,
// peer: { name, avatarUrl }, kind: 'audio'|'video', direction: 'incoming'|'outgoing',
// status: 'completed'|'missed'|'declined'|'no_answer', startedAt, durationSec }], nextCursor }.
// The server already writes one call-log row per call into its chat; this endpoint is a per-user index of them.
export async function fetchCallHistory(now: number = Date.now()): Promise<CallRecord[]> {
  if (!V2_MOCKS_ENABLED) return [];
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

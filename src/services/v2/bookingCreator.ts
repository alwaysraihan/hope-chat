import { V2_MOCKS_ENABLED } from './mockFlag';
import { v2Request } from './v2Http';
/**
 * HopeChat 2.0 creator-booking adapter (backend guide section 6). Rules, the weekly
 * summary and suggest-times use /api/v1/premium-calls/...; sample data shows only when
 * V2_MOCKS_ENABLED and the endpoint is missing. Real bookings / profile come from
 * src/services/premiumCallService.ts.
 */

export type HandledItem = {
  key: string;
  icon: 'bell' | 'calendar' | 'shield' | 'wallet';
  tone: string;
  title: string;
  subtitle: string;
};

export type BookingRules = {
  autoConfirm: boolean;
  minNoticeHours: number;
  windowDays: number;
  breakMinutes: number;
  maxCallsPerDay: number;
  /** Free-time changes allowed up to N hours before a call. */
  changeCutoffHours: number;
  /** Caller gets a full refund if they cancel more than N hours ahead. */
  refundCutoffHours: number;
  paused: boolean;
  daysOff: string[];
};

export type RequestDetail = {
  id: number | null; // null = sample request (no real booking behind it)
  callerName: string;
  durationMinutes: number;
  amountUSD: number;
  /** What the creator receives after the platform fee. */
  payoutUSD: number;
  scheduledAt: string;
  note: string;
  /** null = the backend has not stamped a response time yet. */
  deadlineAt: string | null;
};

export const MIN_NOTICE_OPTIONS = [0, 1, 2, 4, 12, 24];
export const WINDOW_OPTIONS = [3, 7, 14, 30, 60];
export const BREAK_OPTIONS = [0, 5, 10, 15, 30];
export const MAX_CALLS_OPTIONS = [2, 4, 6, 8, 12];
export const CHANGE_CUTOFF_OPTIONS = [1, 2, 6, 12, 24];
export const REFUND_CUTOFF_OPTIONS = [1, 2, 6, 12, 24];

let rules: BookingRules = {
  autoConfirm: true,
  minNoticeHours: 2,
  windowDays: 14,
  breakMinutes: 10,
  maxCallsPerDay: 6,
  changeCutoffHours: 2,
  refundCutoffHours: 2,
  paused: false,
  daysOff: ['2026-03-30 to 2026-03-31'],
};

const RULES = '/api/v1/premium-calls/rules';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** A day off as the screen shows it: one date, or "from to to". */
export function daysOffLabel(d: any): string | null {
  if (typeof d === 'string') return d;
  if (!d || typeof d !== 'object' || !d.from) return null;
  const from = String(d.from).slice(0, 10);
  const to = d.to ? String(d.to).slice(0, 10) : from;
  return to === from ? from : `${from} to ${to}`;
}
/** Screen label -> server range. Free text that is not a date cannot be enforced, so it is null. */
export function parseDayOff(label: string): { from: string; to: string } | null {
  const parts = label.trim().split(/\s*(?:to|–|—|\.\.)\s*/i);
  const [a, b] = [parts[0], parts[1] ?? parts[0]];
  return ISO.test(a) && ISO.test(b) && a <= b ? { from: a, to: b } : null;
}

const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
/** Server rules -> BookingRules; missing fields keep the defaults. Pure. */
export function mapRules(d: any): BookingRules {
  return {
    autoConfirm: typeof d?.autoConfirm === 'boolean' ? d.autoConfirm : true,
    minNoticeHours: n(d?.minNoticeHours, 2),
    windowDays: n(d?.windowDays, 14),
    breakMinutes: n(d?.breakMinutes, 10),
    maxCallsPerDay: n(d?.maxCallsPerDay, 6),
    changeCutoffHours: n(d?.changeCutoffHours, 2),
    refundCutoffHours: n(d?.refundCutoffHours, 2),
    paused: d?.paused === true,
    daysOff: Array.isArray(d?.daysOff) ? (d.daysOff.map(daysOffLabel).filter(Boolean) as string[]) : [],
  };
}

// GET /api/v1/premium-calls/rules -> BookingRules (null when the server has none: nothing real to show)
export async function getBookingRules(): Promise<BookingRules | null> {
  const r = await v2Request('GET', RULES);
  if (r.ok && r.data && typeof r.data === 'object') {
    rules = mapRules(r.data);
    return { ...rules, daysOff: [...rules.daysOff] };
  }
  if (!r.unavailable || !V2_MOCKS_ENABLED) return null;
  return { ...rules, daysOff: [...rules.daysOff] };
}

// PATCH /api/v1/premium-calls/rules (partial BookingRules)
// Resolves false when the change could not be saved, so the screen can undo it.
export async function saveBookingRules(patch: Partial<BookingRules>): Promise<boolean> {
  const body: Record<string, unknown> = { ...patch };
  if (patch.daysOff) {
    const ranges = patch.daysOff.map(parseDayOff);
    // Free text that is not a date would be saved on the phone only and never enforced: refuse it.
    if (ranges.some(x => x == null)) return false;
    body.daysOff = ranges;
  }
  const r = await v2Request('PATCH', RULES, body);
  if (r.ok) {
    rules = { ...rules, ...patch };
    return true;
  }
  if (!r.unavailable || !V2_MOCKS_ENABLED) return false;
  rules = { ...rules, ...patch };
  return true;
}

const HANDLED: Record<string, Pick<HandledItem, 'icon' | 'tone'>> = {
  reminders: { icon: 'bell', tone: '#FF9F0A' },
  changes: { icon: 'calendar', tone: '#0A84FF' },
  refunds: { icon: 'shield', tone: '#7C5CFF' },
  payouts: { icon: 'wallet', tone: '#1FB37A' },
};
const plural = (c: number, one: string, many: string) => `${c} ${c === 1 ? one : many}`;
const HANDLED_TITLE: Record<string, (c: number) => string> = {
  reminders: c => `${plural(c, 'reminder', 'reminders')} sent`,
  changes: c => plural(c, 'time change', 'time changes'),
  refunds: c => plural(c, 'refund', 'refunds'),
  payouts: c => `${plural(c, 'call', 'calls')} paid to your balance`,
};
const HANDLED_SUB: Record<string, string> = {
  reminders: 'To you and your callers', changes: 'All inside your free window', refunds: 'Handled automatically', payouts: 'Completed this week',
};

/** Server summary rows -> cards. Rows with a count of 0 or an unknown kind are dropped. Pure. */
export function mapHandled(rows: any[]): HandledItem[] {
  const out: HandledItem[] = [];
  for (const x of rows) {
    const kind = String(x?.kind);
    const count = Number(x?.count);
    if (!HANDLED[kind] || !Number.isFinite(count) || count <= 0) continue;
    out.push({
      key: String(x.key ?? kind),
      ...HANDLED[kind],
      title: HANDLED_TITLE[kind](Math.round(count)),
      subtitle: typeof x.detail === 'string' && x.detail ? x.detail : HANDLED_SUB[kind],
    });
  }
  return out;
}

// GET /api/v1/premium-calls/automation/summary?range=week -> [{ key, kind, count, detail }]
export async function getHandledForYou(): Promise<HandledItem[]> {
  const r = await v2Request('GET', '/api/v1/premium-calls/automation/summary?range=week');
  if (r.ok) return mapHandled(Array.isArray(r.data) ? r.data : Array.isArray(r.data?.items) ? r.data.items : []);
  if (!r.unavailable || !V2_MOCKS_ENABLED) return [];
  return [
    { key: 'rem', icon: 'bell', tone: '#FF9F0A', title: '36 reminders sent', subtitle: 'To you and your callers' },
    { key: 'chg', icon: 'calendar', tone: '#0A84FF', title: '4 time changes', subtitle: 'All inside your free window' },
    { key: 'ref', icon: 'shield', tone: '#7C5CFF', title: '1 refund', subtitle: 'A caller cancelled 5 hours early' },
    { key: 'pay', icon: 'wallet', tone: '#1FB37A', title: '14 calls paid to your balance', subtitle: 'Completed this week' },
  ];
}

/**
 * The server stamps `respondBy` on PENDING bookings (createdAt + 24 h). Without a booking, or when the
 * server has not stamped one, it is null and the screen states the 24 hour rule without naming a time.
 */
export function getRequestDeadline(booking?: { respondBy?: string | null } | null): string | null {
  const by = booking?.respondBy;
  if (by && Number.isFinite(new Date(by).getTime())) return by;
  if (booking) return null;
  if (!V2_MOCKS_ENABLED) return null;
  return new Date(Date.now() + 24 * 3600 * 1000).toISOString();
}

// Only used when no real booking id is given (preview). Null in release.
export async function getSampleRequest(): Promise<RequestDetail | null> {
  if (!V2_MOCKS_ENABLED) return null;
  return {
    id: null,
    callerName: 'Nusrat Jahan',
    durationMinutes: 15,
    amountUSD: 4.5,
    payoutUSD: 3.83, // 85% of 4.50, the same share the setup screen states
    scheduledAt: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
    note: 'My son has had a fever for 3 days',
    deadlineAt: getRequestDeadline(),
  };
}

/** The button is always offered; `suggestAnotherTime` says honestly when the server cannot do it yet. */
export const CAN_SUGGEST_TIMES: boolean = true;

// POST /api/v1/premium-calls/bookings/:id/suggest-times
// -> sends the caller the creator's open slots; the caller picks one.
export async function suggestAnotherTime(bookingId: number | null): Promise<boolean> {
  if (bookingId == null) return V2_MOCKS_ENABLED;
  const r = await v2Request('POST', `/api/v1/premium-calls/bookings/${bookingId}/suggest-times`);
  if (r.ok) return true;
  return r.unavailable && V2_MOCKS_ENABLED;
}

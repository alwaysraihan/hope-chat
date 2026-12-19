import { V2_MOCKS_ENABLED } from './mockFlag';
import { enc, v2Request } from './v2Http';
/**
 * HopeChat 2.0 caller-booking adapter (backend guide section 5). Reads and writes
 * /api/v1/premium-calls/...; where an endpoint is missing, sample data shows only when
 * V2_MOCKS_ENABLED and release builds fall back to honest defaults or "not available". Real bookings,
 * slots, payments and cancellation requests come from premiumCallService.ts.
 */
import {
  requestBookingCancellation,
  type CallBooking,
  type PremiumCard,
} from '../premiumCallService';

export type CreatorBookingMeta = {
  /** Creator accepts every booking automatically (no "waiting for OK"). */
  autoConfirm: boolean;
  rating: number | null;
  callsCount: number;
  /** Free time-change window: allowed until N hours before the call. */
  freeChangeHours: number;
  /** Full refund when cancelling more than N hours before the call. */
  fullRefundHours: number;
  /** Booking ends and is refunded when the creator is absent N minutes after start. */
  noShowMinutes: number;
  /** Hours the creator has to confirm when autoConfirm is false. */
  confirmWithinHours: number;
  /** Creator is paid N hours after the call unless a problem is reported. */
  payoutDelayHours: number;
  headline: string | null;
};

const DEFAULT_POLICY = { freeChangeHours: 2, fullRefundHours: 2, noShowMinutes: 10, confirmWithinHours: 24, payoutDelayHours: 24 };
const metaCache = new Map<string, CreatorBookingMeta>();

function defaultMeta(userId: string): CreatorBookingMeta {
  const h = hash(userId);
  return {
    autoConfirm: h % 3 !== 0,
    // Release builds: no invented rating or call count.
    rating: V2_MOCKS_ENABLED ? 4.5 + (h % 5) / 10 : null,
    callsCount: V2_MOCKS_ENABLED ? 20 + (h % 200) : 0,
    ...DEFAULT_POLICY,
    headline: null,
  };
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);

/** GET profile/:userId payload -> meta. Missing fields keep today's policy numbers; no rating is invented. Pure. */
export function mapCreatorMeta(p: any, fallback: CreatorBookingMeta): CreatorBookingMeta {
  const pol = p?.policy ?? {};
  return {
    autoConfirm: typeof p?.autoConfirm === 'boolean' ? p.autoConfirm : fallback.autoConfirm,
    rating: typeof p?.ratingAvg === 'number' && p.ratingAvg > 0 ? p.ratingAvg : null,
    callsCount: num(p?.callsCount, 0),
    freeChangeHours: num(pol.freeChangeHours, DEFAULT_POLICY.freeChangeHours),
    fullRefundHours: num(pol.fullRefundHours, DEFAULT_POLICY.fullRefundHours),
    noShowMinutes: num(pol.noShowMinutes, DEFAULT_POLICY.noShowMinutes),
    confirmWithinHours: num(pol.confirmWithinHours, DEFAULT_POLICY.confirmWithinHours),
    payoutDelayHours: num(pol.payoutDelayHours, DEFAULT_POLICY.payoutDelayHours),
    headline: typeof p?.headline === 'string' ? p.headline : null,
  };
}

// GET /api/v1/premium-calls/profile/:userId -> { autoConfirm, ratingAvg, callsCount, policy: {...} }
export async function getCreatorBookingMeta(userId: string): Promise<CreatorBookingMeta> {
  const r = await v2Request('GET', `/api/v1/premium-calls/profile/${enc(userId)}`);
  const raw = r.ok ? (r.data?.profile ?? r.data) : null;
  if (raw && typeof raw === 'object') {
    const m = mapCreatorMeta(raw, defaultMeta(userId));
    metaCache.set(userId, m);
    return m;
  }
  return metaCache.get(userId) ?? defaultMeta(userId);
}

/** Synchronous variant used by list cards: the last real answer for that creator, else the defaults. */
export function getCreatorBookingMetaSync(userId: string): CreatorBookingMeta {
  return metaCache.get(userId) ?? defaultMeta(userId);
}

/** Label for a directory card's `nextFreeAt` (ISO). Pure. */
export function nextFreeFromIso(iso: string, now = Date.now()): string | null {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  const startOf = (x: number) => new Date(new Date(x).setHours(0, 0, 0, 0)).getTime();
  if (t <= now) return 'Free now';
  const days = Math.round((startOf(t) - startOf(now)) / 86_400_000);
  if (days <= 0) return 'Free today';
  if (days === 1) return 'Free tomorrow';
  return days < 7 ? 'Free this week' : 'See open times';
}

// Directory card `nextFreeAt` (ISO) when the server sends it.
export function nextFreeLabel(card: PremiumCard): string {
  if (card.anytime) return 'Free now';
  const iso = (card as PremiumCard & { nextFreeAt?: string | null }).nextFreeAt;
  if (iso) return nextFreeFromIso(iso) ?? 'See open times';
  // No real next-free time on this card: only sample data guesses one.
  if (!V2_MOCKS_ENABLED) return 'See open times';
  const h = hash(card.userId);
  const labels = ['Free today', 'Free tomorrow', 'Free this week', 'Free today evening'];
  return labels[h % labels.length];
}

// MOCK(backend): GET /premium-calls/directory popular ordering (e.g. most booked in 7 days).
export function popularThisWeek(ids: string[]): string[] {
  return ids.slice(0, 4);
}

export type Presence = { online: boolean };
// GET /api/v1/users/:id/presence -> { online, lastSeenAt }
export async function getCreatorPresence(userId: string): Promise<Presence> {
  const r = await v2Request('GET', `/api/v1/users/${enc(userId)}/presence`);
  if (r.ok) return { online: r.data?.online === true };
  if (r.unavailable && V2_MOCKS_ENABLED) return { online: hash(userId) % 2 === 0 };
  return { online: false };
}

export type RefundPreview = {
  /** Fraction of the booking amount returned (0..1). */
  fraction: number;
  full: boolean;
  /** Plain-words reason shown under the amount. */
  reason: string;
  /** Hours until the call starts (may be negative). */
  hoursAhead: number;
};

/** Local policy calculation: used until the server answers, and as the fallback. */
export function getRefundPreview(b: CallBooking, meta: CreatorBookingMeta, now = Date.now()): RefundPreview {
  const hoursAhead = (new Date(b.scheduledAt).getTime() - now) / 3_600_000;
  if (b.status === 'PENDING' || hoursAhead > meta.fullRefundHours) {
    return {
      fraction: 1,
      full: true,
      hoursAhead,
      reason:
        b.status === 'PENDING'
          ? 'Full refund: the booking isn’t confirmed yet. It goes to your HopeChat balance now.'
          : `Full refund: you're cancelling more than ${meta.fullRefundHours} hours before. It goes to your HopeChat balance now.`,
    };
  }
  return {
    fraction: 0,
    full: false,
    hoursAhead,
    reason: `No refund: the call starts in under ${meta.fullRefundHours} hours.`,
  };
}

/** Server `{ refundAmount, fraction?, reason }` -> preview. Pure. */
export function mapRefundPreview(d: any, b: CallBooking, now = Date.now()): RefundPreview | null {
  if (!d || typeof d !== 'object') return null;
  const total = Number(b.totalAmount) || 0;
  const amount = Number(d.refundAmount);
  const fraction = Number.isFinite(Number(d.fraction)) && d.fraction !== null && d.fraction !== undefined
    ? Math.max(0, Math.min(1, Number(d.fraction)))
    : Number.isFinite(amount) && total > 0 ? Math.max(0, Math.min(1, amount / total)) : null;
  if (fraction == null) return null;
  return {
    fraction,
    full: fraction >= 0.999,
    hoursAhead: (new Date(b.scheduledAt).getTime() - now) / 3_600_000,
    reason: String(d.reason || (fraction > 0 ? 'Refund goes to your HopeChat balance.' : 'No refund for this cancellation.')),
  };
}

let instantCancel = false;
/** True once the server has shown it refunds on cancel (a refund preview or an instant cancel worked). */
export const cancelIsInstant = (): boolean => instantCancel;

// GET /api/v1/premium-calls/bookings/:id/refund-preview -> { refundAmount, fraction, reason }. Null when the server has none.
export async function fetchRefundPreview(b: CallBooking): Promise<RefundPreview | null> {
  const r = await v2Request('GET', `/api/v1/premium-calls/bookings/${b.id}/refund-preview`);
  if (!r.ok) return null;
  const p = mapRefundPreview(r.data, b);
  if (p) instantCancel = true;
  return p;
}

/** Can the booking be moved for free right now? */
export function canChangeFree(b: CallBooking, meta: CreatorBookingMeta, now = Date.now()): boolean {
  if (b.status !== 'CONFIRMED' && b.status !== 'PENDING') return false;
  return (new Date(b.scheduledAt).getTime() - now) / 3_600_000 > meta.freeChangeHours;
}

const book = (id: number) => `/api/v1/premium-calls/bookings/${id}`;

// PATCH /api/v1/premium-calls/bookings/:id/reschedule { scheduledAt } -> instant confirm inside the free window.
export async function rescheduleBooking(
  bookingId: number,
  newScheduledAtIso: string,
  _token: string,
): Promise<{ ok: boolean; message?: string }> {
  const r = await v2Request('PATCH', `${book(bookingId)}/reschedule`, { scheduledAt: newScheduledAtIso });
  if (r.ok) return { ok: true };
  if (r.unavailable) {
    if (V2_MOCKS_ENABLED) return { ok: true };
    // Release builds must not claim a change that never reached the server.
    return { ok: false, message: 'Changing the time isn’t available yet. Cancel and book again, or message them.' };
  }
  if (r.status === 409) return { ok: false, message: 'That time was just taken. Please pick another.' };
  return { ok: false, message: r.message || undefined };
}

/**
 * Kept for old imports. Use `cancelIsInstant()`: the copy depends on what the server really does.
 * @deprecated
 */
export const CANCEL_IS_INSTANT = false;

// POST /api/v1/premium-calls/bookings/:id/cancel { reason } (instant, policy refund). While that endpoint is
// missing, falls back to the existing cancel-request endpoint, which an admin approves (`instant: false`).
export async function cancelBookingNow(
  bookingId: number,
  reason: string,
  token: string,
): Promise<{ ok: boolean; message?: string; instant?: boolean }> {
  const r = await v2Request('POST', `${book(bookingId)}/cancel`, { reason: reason || 'Cancelled by caller' });
  if (r.ok) {
    instantCancel = true;
    return { ok: true, instant: true };
  }
  if (!r.unavailable) return { ok: false, message: r.message || undefined };
  const q = await requestBookingCancellation(bookingId, reason || 'Cancelled by caller', token);
  return { ...q, instant: false };
}

// POST /api/v1/premium-calls/bookings/:id/rating { stars, tags[] }
export async function submitBookingRating(
  bookingId: number,
  stars: number,
  tags: string[],
  _token: string,
): Promise<{ ok: boolean }> {
  const r = await v2Request('POST', `${book(bookingId)}/rating`, { stars, tags });
  if (r.ok) return { ok: true };
  // A rating that never reached the server is not "sent": only sample builds pretend.
  return { ok: r.unavailable && V2_MOCKS_ENABLED };
}

export const RATING_TAGS = ['Clear advice', 'On time', 'Kind', 'Too short'];
export const CANCEL_REASONS = ['Feeling better', 'Found another expert', 'Something came up'];

type BookingTimes = CallBooking & { confirmBy?: string | null; payoutAt?: string | null };

/** Deadline by which a creator must confirm a PENDING booking: the server's `confirmBy` when present. */
export function confirmDeadline(b: CallBooking, meta: CreatorBookingMeta): Date {
  const by = (b as BookingTimes).confirmBy;
  const t = by ? new Date(by).getTime() : NaN;
  if (Number.isFinite(t)) return new Date(t);
  const created = new Date(b.scheduledAt).getTime();
  return new Date(Math.min(created, Date.now() + meta.confirmWithinHours * 3_600_000));
}

/** When the creator gets paid: the server's `payoutAt`, else payoutDelayHours after the call ends. */
export function payoutAt(b: CallBooking, meta: CreatorBookingMeta): Date {
  const at = (b as BookingTimes).payoutAt;
  const t = at ? new Date(at).getTime() : NaN;
  if (Number.isFinite(t)) return new Date(t);
  return new Date(new Date(b.scheduledAt).getTime() + (b.durationMinutes + meta.payoutDelayHours * 60) * 60_000);
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

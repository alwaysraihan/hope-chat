import { V2_MOCKS_ENABLED } from './mockFlag';
/**
 * HopeChat 2.0 caller-booking adapter. Everything marked MOCK is sample data:
 * screens import it from here and never inline sample data. Real bookings,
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

// MOCK(backend): GET /premium-calls/profile/:userId should include
// { autoConfirm, ratingAvg, callsCount, policy: { freeChangeHours, fullRefundHours, noShowMinutes, confirmWithinHours, payoutDelayHours } }
export async function getCreatorBookingMeta(userId: string): Promise<CreatorBookingMeta> {
  const h = hash(userId);
  return {
    autoConfirm: h % 3 !== 0,
    // Release builds: no invented rating or call count.
    rating: V2_MOCKS_ENABLED ? 4.5 + (h % 5) / 10 : null,
    callsCount: V2_MOCKS_ENABLED ? 20 + (h % 200) : 0,
    freeChangeHours: 2,
    fullRefundHours: 2,
    noShowMinutes: 10,
    confirmWithinHours: 24,
    payoutDelayHours: 24,
    headline: null,
  };
}

/** Synchronous variant used by list cards (same mock rules). */
export function getCreatorBookingMetaSync(userId: string): CreatorBookingMeta {
  const h = hash(userId);
  return {
    autoConfirm: h % 3 !== 0,
    // Release builds: no invented rating or call count.
    rating: V2_MOCKS_ENABLED ? 4.5 + (h % 5) / 10 : null,
    callsCount: V2_MOCKS_ENABLED ? 20 + (h % 200) : 0,
    freeChangeHours: 2,
    fullRefundHours: 2,
    noShowMinutes: 10,
    confirmWithinHours: 24,
    payoutDelayHours: 24,
    headline: null,
  };
}

// MOCK(backend): directory card should carry nextFreeAt (ISO) computed from the creator's schedule.
export function nextFreeLabel(card: PremiumCard): string {
  if (card.anytime) return 'Free now';
  // Release builds: no real next-free time yet, so don't guess one.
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
// MOCK(backend): presence socket event / GET /users/:id/presence for the creator.
export async function getCreatorPresence(userId: string): Promise<Presence> {
  if (!V2_MOCKS_ENABLED) return { online: false };
  return { online: hash(userId) % 2 === 0 };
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

// MOCK(backend): GET /premium-calls/bookings/:id/refund-preview -> { refundAmount, reason }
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

/** Can the booking be moved for free right now? */
export function canChangeFree(b: CallBooking, meta: CreatorBookingMeta, now = Date.now()): boolean {
  if (b.status !== 'CONFIRMED' && b.status !== 'PENDING') return false;
  return (new Date(b.scheduledAt).getTime() - now) / 3_600_000 > meta.freeChangeHours;
}

// MOCK(backend): PATCH /premium-calls/bookings/:id/reschedule { scheduledAt } -> instant confirm inside the free window.
export async function rescheduleBooking(
  _bookingId: number,
  _newScheduledAtIso: string,
  _token: string,
): Promise<{ ok: boolean; message?: string }> {
  // Release builds must not claim a change that never reached the server.
  if (!V2_MOCKS_ENABLED) return { ok: false, message: 'Changing the time isn’t available yet. Cancel and book again, or message them.' };
  return { ok: true };
}

// MOCK(backend): POST /premium-calls/bookings/:id/cancel (instant, policy refund). Today this
// falls back to the existing cancel-request endpoint, which an admin approves.
/**
 * True once the backend refunds on cancel; until then a cancel is a request.
 * Not tied to V2_MOCKS_ENABLED: the button calls the real endpoint, so the copy
 * must match what the server does even in debug builds.
 */
export const CANCEL_IS_INSTANT = false;

export async function cancelBookingNow(
  bookingId: number,
  reason: string,
  token: string,
): Promise<{ ok: boolean; message?: string }> {
  return requestBookingCancellation(bookingId, reason || 'Cancelled by caller', token);
}

// MOCK(backend): POST /premium-calls/bookings/:id/rating { stars, tags[] }
export async function submitBookingRating(
  _bookingId: number,
  _stars: number,
  _tags: string[],
  _token: string,
): Promise<{ ok: boolean }> {
  return { ok: true };
}

export const RATING_TAGS = ['Clear advice', 'On time', 'Kind', 'Too short'];
export const CANCEL_REASONS = ['Feeling better', 'Found another expert', 'Something came up'];

/** Deadline by which a creator must confirm a PENDING booking. */
// MOCK(backend): booking.confirmBy (ISO) set at creation; auto-refund job runs at that time.
export function confirmDeadline(b: CallBooking, meta: CreatorBookingMeta): Date {
  const created = new Date(b.scheduledAt).getTime();
  return new Date(Math.min(created, Date.now() + meta.confirmWithinHours * 3_600_000));
}

/** When the creator gets paid: payoutDelayHours after the call ends. */
export function payoutAt(b: CallBooking, meta: CreatorBookingMeta): Date {
  return new Date(new Date(b.scheduledAt).getTime() + (b.durationMinutes + meta.payoutDelayHours * 60) * 60_000);
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

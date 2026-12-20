import type { CallBooking } from '../../../services/premiumCallService';

export type DayKey = 'today' | 'tomorrow';

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** Confirmed (or live / finished) calls on a given day, earliest first. */
export function callsOn(bookings: CallBooking[], day: Date): CallBooking[] {
  return bookings
    .filter(b => (b.status === 'CONFIRMED' || b.status === 'IN_CALL' || b.status === 'COMPLETED') && sameDay(new Date(b.scheduledAt), day))
    .sort((a, b) => +new Date(a.scheduledAt) - +new Date(b.scheduledAt));
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

/** Requests waiting for the creator, soonest call first. */
export function needsYou(bookings: CallBooking[]): CallBooking[] {
  return bookings.filter(b => b.status === 'PENDING').sort((a, b) => +new Date(a.scheduledAt) - +new Date(b.scheduledAt));
}

/** Money the creator has earned this week, and money still to be released. */
export function totals(bookings: CallBooking[], now = Date.now()) {
  const week = bookings.filter(b => b.status === 'COMPLETED' && now - new Date(b.completedAt ?? b.scheduledAt).getTime() < 7 * 24 * 3600 * 1000);
  const soon = bookings.filter(b => b.status === 'CONFIRMED' || b.status === 'IN_CALL');
  return {
    weekAmount: week.reduce((s, b) => s + b.calleePayout, 0),
    weekCalls: week.length,
    soonAmount: soon.reduce((s, b) => s + b.calleePayout, 0),
  };
}

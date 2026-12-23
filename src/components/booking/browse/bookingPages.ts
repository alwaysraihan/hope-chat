import type { CallBooking } from '../../../services/premiumCallService';

/** Bookings asked for at a time. */
export const BOOKINGS_PAGE = 20;

const at = (b: CallBooking) => new Date(b.scheduledAt).getTime();

/** Adds a page to what we have: the newer copy of a booking wins, latest scheduled first. */
export function mergeBookings(have: CallBooking[], page: CallBooking[]): CallBooking[] {
  const byId = new Map(have.map(b => [b.id, b]));
  for (const b of page) byId.set(b.id, b);
  return [...byId.values()].sort((a, b) => at(b) - at(a) || b.id - a.id);
}

/** Server cursor for "older than the last one we have". */
export const cursorOf = (list: CallBooking[]): string | undefined => {
  const last = list[list.length - 1];
  return last ? `${new Date(last.scheduledAt).toISOString()}_${last.id}` : undefined;
};

/**
 * Whether there may be more to load. A server without paging sends its whole list
 * every time: more than we asked for, or nothing we did not already have.
 */
export const mayHaveMore = (pageSize: number, added: number): boolean => pageSize === BOOKINGS_PAGE && added > 0;

/** Pages run from the furthest future back, so the next call may still be on a later page. */
export const stillInFuture = (list: CallBooking[], now = Date.now()): boolean =>
  list.length > 0 && at(list[list.length - 1]) > now;

export type MonthSection = { title: string; data: CallBooking[] };

/** Past bookings under their month, keeping the order given. */
export function byMonth(list: CallBooking[], locale = 'en-GB', now = new Date()): MonthSection[] {
  const out: MonthSection[] = [];
  for (const b of list) {
    const d = new Date(b.scheduledAt);
    const title = d.toLocaleDateString(locale, d.getFullYear() === now.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' });
    const last = out[out.length - 1];
    if (last?.title === title) last.data.push(b);
    else out.push({ title, data: [b] });
  }
  return out;
}

/** Pure helpers for the booking screens after a time is booked (status words, room window). */

export type ChipTone = 'ok' | 'wait' | 'no' | 'done';
export type ChipSpec = { label: string; tone: ChipTone };

/** Minutes before the start when the waiting room (and the Join button) opens. */
export const ROOM_OPENS_MIN = 5;

/** Plain words for a booking status. Never colour alone: the label always carries the meaning. */
export function chipFor(status: string, refunded = false): ChipSpec {
  switch (status) {
    case 'CONFIRMED':
      return { label: 'Confirmed', tone: 'ok' };
    case 'IN_CALL':
      return { label: 'In call', tone: 'ok' };
    case 'COMPLETED':
      return { label: 'Completed', tone: 'done' };
    case 'CLOSED':
      return { label: 'Completed', tone: 'done' };
    case 'CANCELLED':
    case 'NO_SHOW':
      return refunded ? { label: 'Refunded', tone: 'no' } : { label: 'Cancelled', tone: 'no' };
    default:
      return { label: 'Waiting for approval', tone: 'wait' };
  }
}

export type RoomState = 'before' | 'open' | 'over';

/** before: room not open yet; open: from 5 min early until the booked length has passed; over: finished. */
export function roomState(startMs: number, durationMin: number, status: string, now = Date.now()): RoomState {
  if (status !== 'CONFIRMED' && status !== 'IN_CALL') return status === 'PENDING' ? 'before' : 'over';
  if (now < startMs - ROOM_OPENS_MIN * 60_000) return 'before';
  if (now > startMs + durationMin * 60_000) return 'over';
  return 'open';
}

export function roomOpensAt(startMs: number): Date {
  return new Date(startMs - ROOM_OPENS_MIN * 60_000);
}

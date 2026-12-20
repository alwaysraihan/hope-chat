import type { CallBooking } from '../../../services/premiumCallService';
import { convertFromUSD } from '../../../utils/currency';
import type { AppColors } from '../../../context/ThemeContext';
import type { ChipKind } from './StatusChip';

/** Hope Wish still CONFIRMED a full day after its due date. */
export function isWishPastDue(b: CallBooking, now = Date.now()): boolean {
  return !!b.isHopeWish && b.status === 'CONFIRMED' && new Date(b.scheduledAt).getTime() + 86_400_000 < now;
}

export function statusWord(b: CallBooking, c: AppColors, cur: string): { label: string; color: string; next: string; kind: ChipKind } {
  const refunded = b.refundedAmount ? convertFromUSD(b.refundedAmount, cur).display : null;
  // A cancel the caller asked for is waiting on an admin: say that, not the old status.
  if (b.cancelStatus === 'REQUESTED' && (b.status === 'PENDING' || b.status === 'CONFIRMED'))
    return { label: 'Cancel requested', kind: 'wait', color: c.warning, next: 'We’ll tell you when it’s approved' };
  switch (b.status) {
    case 'PENDING':
      return { label: 'Waiting for approval', kind: 'wait', color: c.warning, next: b.isHopeWish ? 'Waiting for the creator to accept' : 'Refunded automatically if there’s no answer in time' };
    case 'CONFIRMED':
      // A wish whose due date has passed is not "in progress" any more; say so plainly.
      if (b.isHopeWish && isWishPastDue(b))
        return { label: 'Past due date', kind: 'wait', color: c.warning, next: 'Open the chat to check on it' };
      // A call whose time is over but was never marked completed: don't keep saying "Confirmed".
      if (!b.isHopeWish && new Date(b.scheduledAt).getTime() + (b.durationMinutes + 10) * 60_000 < Date.now())
        return { label: 'Ended', kind: 'done', color: c.textSecondary, next: 'The time for this call has passed' };
      return { label: b.isHopeWish ? 'In progress' : 'Confirmed', kind: b.isHopeWish ? 'busy' : 'ok', color: b.isHopeWish ? '#0A84FF' : c.success, next: b.isHopeWish ? 'The video arrives in your chat' : 'The call opens in your chat 5 minutes early' };
    case 'IN_CALL':
      return { label: 'In call', kind: 'ok', color: c.success, next: 'Happening now' };
    case 'COMPLETED':
      return { label: 'Completed', kind: 'done', color: c.textSecondary, next: b.isHopeWish ? 'Delivered' : 'Tap to rate your call' };
    case 'CANCELLED':
      return { label: 'Cancelled', kind: 'no', color: c.error, next: refunded ? `Refunded ${refunded}` : 'Cancelled' };
    case 'NO_SHOW':
      return { label: 'Refunded', kind: 'ok', color: c.success, next: `${refunded ?? 'Full amount'} returned automatically` };
    default:
      return { label: 'Ended', kind: 'done', color: c.textSecondary, next: 'Ended' };
  }
}


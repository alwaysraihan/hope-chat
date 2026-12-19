import { V2_MOCKS_ENABLED } from './mockFlag';
/**
 * HopeChat 2.0 creator-booking adapter. Everything here is MOCKED: screens must
 * import this data from here and never inline sample data. Real bookings /
 * profile come from src/services/premiumCallService.ts.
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
  daysOff: ['Eid, 30-31 Mar'],
};

// MOCK(backend): GET /api/v1/premium-calls/rules -> BookingRules
// Without the backend there is nothing real to show or save, so release builds get null.
export async function getBookingRules(): Promise<BookingRules | null> {
  if (!V2_MOCKS_ENABLED) return null;
  return { ...rules, daysOff: [...rules.daysOff] };
}

// MOCK(backend): PATCH /api/v1/premium-calls/rules (partial BookingRules)
// Resolves false when the change could not be saved, so the screen can undo it.
export async function saveBookingRules(patch: Partial<BookingRules>): Promise<boolean> {
  if (!V2_MOCKS_ENABLED) return false;
  rules = { ...rules, ...patch };
  return true;
}

// MOCK(backend): GET /api/v1/premium-calls/automation/summary?range=week
export async function getHandledForYou(): Promise<HandledItem[]> {
  if (!V2_MOCKS_ENABLED) return [];
  return [
    { key: 'rem', icon: 'bell', tone: '#FF9F0A', title: '36 reminders sent', subtitle: 'To you and your callers' },
    { key: 'chg', icon: 'calendar', tone: '#0A84FF', title: '4 time changes', subtitle: 'All inside your free window' },
    { key: 'ref', icon: 'shield', tone: '#7C5CFF', title: '1 refund', subtitle: 'A caller cancelled 5 hours early' },
    { key: 'pay', icon: 'wallet', tone: '#1FB37A', title: '14 calls paid to your balance', subtitle: 'Completed this week' },
  ];
}

/** MOCK(backend): the server should stamp a `respondBy` on PENDING bookings
 * (createdAt + 24 h), see backend guide section 6. Null until it does: the screen then
 * states the 24 hour rule without naming a time. */
export function getRequestDeadline(): string | null {
  if (!V2_MOCKS_ENABLED) return null;
  return new Date(Date.now() + 24 * 3600 * 1000).toISOString();
}

// MOCK(backend): used only when no real booking id is given (preview). Null in release.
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

/** True when "Suggest a time" can really reach the caller. */
export const CAN_SUGGEST_TIMES: boolean = V2_MOCKS_ENABLED;

// MOCK(backend): POST /api/v1/premium-calls/bookings/:id/suggest-times
// -> sends the caller the creator's open slots; the caller picks one.
export async function suggestAnotherTime(_bookingId: number | null): Promise<boolean> {
  return CAN_SUGGEST_TIMES;
}

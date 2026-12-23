import type { PremiumCallProfile } from '../../../services/premiumCallService';
import { fmt12 } from '../caller/slots';
import { DURATION_OPTIONS } from '../caller/durations';

/** Lengths they set a price for, in USD. */
export function callPrices(p: PremiumCallProfile | null): { minutes: number; usd: number }[] {
  if (!p) return [];
  return DURATION_OPTIONS.map(o => ({ minutes: o.minutes, usd: Number(p[o.priceKey] ?? 0) })).filter(x => x.usd > 0);
}

const DAYS = [
  ['saturday', 'Saturday', 'শনিবার'],
  ['sunday', 'Sunday', 'রবিবার'],
  ['monday', 'Monday', 'সোমবার'],
  ['tuesday', 'Tuesday', 'মঙ্গলবার'],
  ['wednesday', 'Wednesday', 'বুধবার'],
  ['thursday', 'Thursday', 'বৃহস্পতিবার'],
  ['friday', 'Friday', 'শুক্রবার'],
] as const;

/** The days they take calls, week starting Saturday. Days without hours are left out. */
export function hoursByDay(p: PremiumCallProfile | null, bn: boolean): { day: string; times: string[] }[] {
  const week = p?.weeklySchedule ?? {};
  return DAYS.map(([key, en, b]) => ({
    day: bn ? b : en,
    times: (Array.isArray(week[key]) ? week[key]! : []).filter(t => t?.start && t?.end).map(t => `${fmt12(t.start)} – ${fmt12(t.end)}`),
  })).filter(d => d.times.length > 0);
}

/** Rating, calls and rules as the server sent them. Nothing is made up when a field is missing. */
export function creatorFacts(p: PremiumCallProfile | null) {
  const x = (p ?? {}) as Record<string, any>;
  const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
  return {
    paused: x.paused === true,
    autoConfirm: x.autoConfirm === true,
    rating: n(x.ratingAvg, 0) || null,
    ratings: n(x.ratingCount, 0),
    calls: n(x.callsCount, 0),
    confirmHours: n(x.policy?.confirmWithinHours, 24),
    refundHours: n(x.policy?.fullRefundHours, 2),
  };
}

/** 950, 45.2K, 1.3M: rounded down, so it never claims more than there are. */
export function shortCount(n: number): string {
  const cut = (v: number) => String(Math.floor(v * 10) / 10);
  return n >= 1e6 ? `${cut(n / 1e6)}M` : n >= 1e3 ? `${cut(n / 1e3)}K` : String(n);
}

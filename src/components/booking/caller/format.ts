import { useEffect, useState } from 'react';

export function fmtTime(d: Date): string {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export function fmtDay(d: Date): string {
  const t = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, t)) return 'Today';
  const tm = new Date(t.getTime() + 86_400_000);
  if (same(d, tm)) return 'Tomorrow';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "1 h 12 min", "8 min", "2 d 3 h" */
export function fmtCountdown(ms: number): string {
  if (ms <= 0) return 'now';
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${Math.max(m, 1)} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${m % 60} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

/** Re-renders every `everyMs` so countdowns stay live. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** The refund rule in one plain sentence, shown before the user commits. */
export function refundRuleText(opts: { fullRefundHours: number; firstName: string }): string {
  const h = opts.fullRefundHours;
  return `Change the time or cancel for a full refund up to ${h} ${h === 1 ? 'hour' : 'hours'} before. If ${opts.firstName} doesn’t join, you get it all back.`;
}

/** Booking-chat action line: when the waiting room opens (5 minutes early). */
export function waitingRoomOpensAt(start: Date): Date {
  return new Date(start.getTime() - 5 * 60_000);
}

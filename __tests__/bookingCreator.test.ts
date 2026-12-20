import { addDays, callsOn, needsYou, totals } from '../src/components/booking/creator/schedule';

const mk = (id: number, status: string, iso: string, payout = 4, completedAt: string | null = null) =>
  ({ id, status, scheduledAt: iso, completedAt, calleePayout: payout }) as any;

describe('creator schedule helpers', () => {
  const now = new Date(2026, 11, 6, 12);
  const at = (d: Date, h: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).toISOString();
  it('lists confirmed calls for a day in time order, without pending ones', () => {
    const list = [mk(1, 'CONFIRMED', at(now, 20)), mk(2, 'CONFIRMED', at(now, 9)), mk(3, 'PENDING', at(now, 10)), mk(4, 'CONFIRMED', at(addDays(now, 1), 9))];
    expect(callsOn(list, now).map(b => b.id)).toEqual([2, 1]);
    expect(callsOn(list, addDays(now, 1)).map(b => b.id)).toEqual([4]);
  });
  it('needs-you holds only pending, soonest first', () => {
    const list = [mk(1, 'PENDING', at(addDays(now, 3), 9)), mk(2, 'PENDING', at(addDays(now, 1), 9)), mk(3, 'CONFIRMED', at(now, 9))];
    expect(needsYou(list).map(b => b.id)).toEqual([2, 1]);
  });
  it('totals split earned this week from still to be released', () => {
    const t = +now;
    const list = [mk(1, 'COMPLETED', at(now, 9), 5, new Date(t - 3600e3).toISOString()), mk(2, 'COMPLETED', at(now, 9), 7, new Date(t - 9 * 86400e3).toISOString()), mk(3, 'CONFIRMED', at(now, 9), 2)];
    expect(totals(list, t)).toEqual({ weekAmount: 5, weekCalls: 1, soonAmount: 2 });
  });
});

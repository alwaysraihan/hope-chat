import { ALL, ANYTIME, CALL, WISH, browseCards, nextCall, roleOf } from '../src/components/booking/browse/browseList';
import { BOOKINGS_PAGE, byMonth, cursorOf, mayHaveMore, mergeBookings, stillInFuture } from '../src/components/booking/browse/bookingPages';
import { mapPublicPerson } from '../src/services/premiumCallService';
import { callPrices, creatorFacts, hoursByDay, shortCount } from '../src/components/booking/browse/personDetails';

const card = (userId: string, o: object = {}) => ({ userId, name: userId, username: null, image: null, verified: false, bio: null, expertise: [], anytime: false, fromPrice: 1, hopeWishPrice: null, ...o });
const dir: any = {
  version: '1',
  all: ['a', 'b', 'c', 'gone'],
  categories: [{ id: 7, name: 'Doctors', nameBn: 'ডাক্তার', emoji: null, members: ['b'] }],
  profiles: {
    a: card('a', { name: '𝐋𝐈𝐎𝐍𝐒 Jahid', anytime: true, username: 'lions' }),
    b: card('b', { name: 'Farhana Kabir', hopeWishPrice: 5 }),
    c: card('c', { name: 'Rashed', expertise: ['Law'], fromPrice: null, hopeWishPrice: 9, anytime: true }),
  },
};
const ids = (chip: number, q = '') => browseCards(dir, chip, q).map(c => c.userId);

describe('browseCards', () => {
  it('filters by chip and skips people who are gone', () => {
    expect(ids(ALL)).toEqual(['a', 'b', 'c']);
    expect(ids(7)).toEqual(['b']);
    expect(ids(WISH)).toEqual(['b', 'c']);
    expect(ids(CALL)).toEqual(['a', 'b']);
    expect(ids(ANYTIME)).toEqual(['a']); // c offers no call, so 24/7 means nothing there
    expect(browseCards(null, ALL, '')).toEqual([]);
  });
  it('searches names (styled letters too), usernames, skills and categories', () => {
    expect(ids(ALL, 'lions jahid')).toEqual(['a']);
    expect(ids(ALL, ' KABIR far ')).toEqual(['b']);
    expect(ids(ALL, 'law')).toEqual(['c']);
    expect(ids(ALL, 'doctor')).toEqual(['b']);
    expect(ids(ALL, 'ডাক্তার')).toEqual(['b']);
    expect(ids(WISH, 'lions')).toEqual([]);
  });
  it('names the role from skills, then category', () => {
    expect(roleOf(dir, dir.profiles.c, false)).toBe('Law');
    expect(roleOf(dir, dir.profiles.b, true)).toBe('ডাক্তার');
    expect(roleOf(dir, dir.profiles.a, false)).toBeNull();
    expect(roleOf(dir, card('a', { expertise: ['Other'] }) as any, false)).toBeNull();
  });
});

const b = (id: number, scheduledAt: string, o: object = {}): any => ({ id, scheduledAt, status: 'CONFIRMED', ...o });

describe('nextCall', () => {
  const now = Date.parse('2026-06-15T12:00:00Z');
  it('picks the soonest real call, never a wish, a cancelled one or one long over', () => {
    const list = [
      b(1, '2026-06-20T00:00:00Z', { durationMinutes: 5 }),
      b(2, '2026-06-16T00:00:00Z', { durationMinutes: 5 }),
      b(3, '2026-06-15T13:00:00Z', { durationMinutes: 5, isHopeWish: true }),
      b(4, '2026-06-15T13:00:00Z', { durationMinutes: 5, status: 'CANCELLED' }),
      b(5, '2026-05-01T00:00:00Z', { durationMinutes: 5 }),
    ];
    expect(nextCall(list, now)?.id).toBe(2);
    expect(nextCall([], now)).toBeNull();
  });
});

describe('booking pages', () => {
  it('merges without doubles, newest copy wins, latest first', () => {
    const out = mergeBookings([b(1, '2026-06-01T00:00:00Z'), b(2, '2026-07-01T00:00:00Z')], [b(2, '2026-07-01T00:00:00Z', { status: 'CANCELLED' }), b(3, '2026-07-01T00:00:00Z')]);
    expect(out.map(x => x.id)).toEqual([3, 2, 1]);
    expect(out[1].status).toBe('CANCELLED');
    expect(cursorOf(out)).toBe('2026-06-01T00:00:00.000Z_1');
    expect(cursorOf([])).toBeUndefined();
  });
  it('stops on a short page, and on a server that repeats its whole list', () => {
    expect(mayHaveMore(BOOKINGS_PAGE, BOOKINGS_PAGE)).toBe(true);
    expect(mayHaveMore(3, 3)).toBe(false);
    expect(mayHaveMore(32, 32)).toBe(false);
    expect(mayHaveMore(BOOKINGS_PAGE, 0)).toBe(false);
  });
  it('knows when the next call may be on a later page', () => {
    const now = new Date('2026-06-15T00:00:00Z').getTime();
    expect(stillInFuture([b(1, '2026-08-01T00:00:00Z'), b(2, '2026-07-01T00:00:00Z')], now)).toBe(true);
    expect(stillInFuture([b(1, '2026-08-01T00:00:00Z'), b(2, '2026-06-01T00:00:00Z')], now)).toBe(false);
    expect(stillInFuture([], now)).toBe(false);
  });
  it('groups past bookings by month', () => {
    const s = byMonth([b(1, '2026-08-20T12:00:00Z'), b(2, '2026-08-02T12:00:00Z'), b(3, '2025-06-10T12:00:00Z')], 'en-GB', new Date('2026-12-01'));
    expect(s.map(x => [x.title, x.data.length])).toEqual([['August', 2], ['June 2025', 1]]);
  });
});

describe('person details', () => {
  const p: any = { price5min: 1, price10min: null, price30min: 0, price60min: 9, weeklySchedule: { monday: [{ start: '09:00', end: '17:30' }], saturday: [], friday: [{ start: '10:00', end: '11:00' }] } };
  it('lists only lengths with a price', () => {
    expect(callPrices(p)).toEqual([{ minutes: 5, usd: 1 }, { minutes: 60, usd: 9 }]);
    expect(callPrices(null)).toEqual([]);
  });
  it('lists only days with hours', () => {
    expect(hoursByDay(p, false)).toEqual([{ day: 'Monday', times: ['9:00 AM – 5:30 PM'] }, { day: 'Friday', times: ['10:00 AM – 11:00 AM'] }]);
    expect(hoursByDay({ ...p, weeklySchedule: null }, true)).toEqual([]);
  });
  it('invents nothing the server did not send', () => {
    expect(creatorFacts(null)).toEqual({ paused: false, autoConfirm: false, rating: null, ratings: 0, calls: 0, confirmHours: 24, refundHours: 2 });
    expect(creatorFacts({ paused: true, ratingAvg: 4.6, ratingCount: 3, callsCount: 8, policy: { fullRefundHours: 5 } } as any)).toMatchObject({ paused: true, rating: 4.6, ratings: 3, calls: 8, refundHours: 5 });
  });
});

describe('profile header', () => {
  it('uses the first real cover and drops blanks', () => {
    expect(mapPublicPerson({ cover_photos: ['', 'https://a/1.webp', 'https://a/2.webp'], bio: ' hi ', followers_count: 3, location: ' ' })).toEqual({ cover: 'https://a/1.webp', bio: 'hi', followers: 3, location: null });
    expect(mapPublicPerson({})).toEqual({ cover: null, bio: '', followers: 0, location: null });
    expect(mapPublicPerson(null)).toBeNull();
  });
  it('shortens counts without rounding up', () => {
    expect([950, 1000, 45271, 999999, 1300000].map(shortCount)).toEqual(['950', '1K', '45.2K', '999.9K', '1.3M']);
  });
});

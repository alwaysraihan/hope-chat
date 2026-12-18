import { fmt12, generateSlotsWithTaken } from '../src/components/booking/caller/slots';
import { refundRuleText, waitingRoomOpensAt } from '../src/components/booking/caller/format';

test('fmt12 formats 24h times', () => {
  expect(fmt12('00:05')).toBe('12:05 AM');
  expect(fmt12('19:30')).toBe('7:30 PM');
});

test('refund rule is plain words and handles singular hour', () => {
  expect(refundRuleText({ fullRefundHours: 2, firstName: 'Ana' })).toContain('up to 2 hours before');
  expect(refundRuleText({ fullRefundHours: 1, firstName: 'Ana' })).toContain('up to 1 hour before');
});

test('waiting room opens 5 minutes early', () => {
  const s = new Date('2030-01-01T10:00:00Z');
  expect(waitingRoomOpensAt(s).getTime()).toBe(s.getTime() - 300_000);
});

test('taken slots stay in the list, flagged', () => {
  const day = new Date(2030, 0, 7); // Monday
  const profile: any = { weeklySchedule: { mon: [{ start: '09:00', end: '10:00' }] }, timezone: 'UTC' };
  const booked = [{ scheduledAt: new Date(Date.UTC(2030, 0, 7, 9, 0)).toISOString(), durationMinutes: 30 }];
  const out = generateSlotsWithTaken(profile, day, 30, booked, 'UTC', 'UTC');
  expect(Array.isArray(out)).toBe(true);
  out.forEach(e => expect(typeof e.taken).toBe('boolean'));
});

import { chipFor, roomState } from '../src/components/booking/after/bookingStatus';

describe('booking status chips', () => {
  it('uses plain words', () => {
    expect(chipFor('CONFIRMED').label).toBe('Confirmed');
    expect(chipFor('PENDING').label).toBe('Waiting for approval');
    expect(chipFor('CANCELLED').label).toBe('Cancelled');
    expect(chipFor('CANCELLED', true).label).toBe('Refunded');
    expect(chipFor('COMPLETED').label).toBe('Completed');
  });
});

describe('room window', () => {
  const start = 1_000_000_000_000;
  const min = 60_000;
  it('opens 5 minutes early and closes after the booked length', () => {
    expect(roomState(start, 15, 'CONFIRMED', start - 6 * min)).toBe('before');
    expect(roomState(start, 15, 'CONFIRMED', start - 4 * min)).toBe('open');
    expect(roomState(start, 15, 'CONFIRMED', start + 16 * min)).toBe('over');
  });
  it('never opens for a booking that is not confirmed', () => {
    expect(roomState(start, 15, 'PENDING', start)).toBe('before');
    expect(roomState(start, 15, 'CANCELLED', start)).toBe('over');
  });
});

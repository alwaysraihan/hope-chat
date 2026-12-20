import { nextFreeLine } from '../src/components/booking/browse/nextFree';

describe('nextFreeLine', () => {
  it('words a free label as Next free', () => {
    expect(nextFreeLine('Free now')).toBe('Next free: Now');
    expect(nextFreeLine('Free today evening')).toBe('Next free: Today evening');
  });
  it('leaves other labels alone', () => {
    expect(nextFreeLine('See open times')).toBe('See open times');
  });
});

import { shouldEmitTyping, shouldShowIncomingTyping } from '../typingGate';

describe('typing gate', () => {
  it('sends and shows typing only when the indicator is on', () => {
    expect(shouldEmitTyping(true)).toBe(true);
    expect(shouldShowIncomingTyping(true)).toBe(true);
  });
  it('is reciprocal: off hides both directions', () => {
    expect(shouldEmitTyping(false)).toBe(false);
    expect(shouldShowIncomingTyping(false)).toBe(false);
  });
});

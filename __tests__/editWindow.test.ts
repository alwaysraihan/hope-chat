import { isWithinEditWindow, MESSAGE_EDIT_WINDOW_MS } from '../src/utils/messageMerge';

describe('edit window', () => {
  const now = Date.UTC(2026, 0, 1, 12);
  it('allows edits for 10 minutes and no longer, like the server', () => {
    expect(MESSAGE_EDIT_WINDOW_MS).toBe(600_000);
    expect(isWithinEditWindow(new Date(now - 599_000), now)).toBe(true);
    expect(isWithinEditWindow(new Date(now - 600_000), now)).toBe(false);
  });
  it('refuses a message with no usable time', () => {
    expect(isWithinEditWindow(undefined, now)).toBe(false);
    expect(isWithinEditWindow('nope', now)).toBe(false);
  });
});

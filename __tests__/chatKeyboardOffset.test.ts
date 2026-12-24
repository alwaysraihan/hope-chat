import { chatKeyboardOffset } from '../src/utils/chatKeyboardOffset';

describe('chatKeyboardOffset', () => {
  it('is the room above the chat, from sizes alone (Pixel, gesture navigation)', () => {
    // 923 dp content view, 813 dp chat body: the header and status bar take 110 dp.
    expect(chatKeyboardOffset({ contentHeight: 923, hostHeight: 813, fallbackTop: 0 })).toBe(110);
  });

  it('gives the same answer whatever the on-screen position says (Samsung, 3-button navigation)', () => {
    // measureInWindow reported 86 here (no status bar), 110 on the Pixel: sizes do not care.
    expect(chatKeyboardOffset({ contentHeight: 780, hostHeight: 670, fallbackTop: 86 })).toBe(110);
  });

  it('falls back to the measured top before the chat has a size', () => {
    expect(chatKeyboardOffset({ contentHeight: 923, hostHeight: null, fallbackTop: 110 })).toBe(110);
    expect(chatKeyboardOffset({ contentHeight: 923, hostHeight: 0, fallbackTop: 110 })).toBe(110);
  });
});

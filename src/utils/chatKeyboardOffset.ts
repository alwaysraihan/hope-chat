/**
 * How far keyboard-controller should treat the chat as sitting from the top of the screen, so the
 * message box ends up right on the keyboard.
 *
 * keyboard-controller works in the app's content-view frame (its window height is the content
 * view's height). The chat body runs to the bottom of that view, so the right offset is simply
 * "content height minus chat height": two plain sizes, the same on every phone. The old way read
 * the chat's on-screen top with measureInWindow, which counts the status bar on some phones and not
 * on others (it differed between a Pixel and a Samsung with 3-button navigation), so one fix always
 * broke the other: a gap above the keyboard, or the box hidden under it.
 */
export function chatKeyboardOffset(a: {
  contentHeight: number;
  hostHeight: number | null;
  fallbackTop: number;
}): number {
  const { contentHeight, hostHeight, fallbackTop } = a;
  if (hostHeight != null && hostHeight > 0 && contentHeight > hostHeight) {
    return contentHeight - hostHeight;
  }
  return fallbackTop;
}

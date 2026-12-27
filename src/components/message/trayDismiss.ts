import { createDoubleTap } from '../../utils/composerText';

/** The message list and the composer are far apart in the tree; this lets a tap on the messages close the open tray. */
let close: (() => void) | null = null;

/** The composer sets this while its emoji or quick reply tray is open. Returns the clean-up. */
export function onTapOutsideTray(fn: () => void): () => void {
  close = fn;
  return () => { if (close === fn) close = null; };
}

export const tapOutsideTray = (): void => close?.();

/**
 * Two quick taps on the chat's empty background open the quick replies. A tap on a message is that message's own.
 * A finger that moved or stayed was scrolling or holding, not tapping.
 */
type Touch = { nativeEvent: { pageX: number; pageY: number; touches?: readonly unknown[] } };
const TAP_MS = 250;
const TAP_REACH = 10;
let open: (() => void) | null = null;
let down: { x: number; y: number; at: number } | null = null;
let onMessage = false;
let doubleTap = createDoubleTap();

/** The composer sets this while it is on screen. Returns the clean-up. */
export function onDoubleTapBackground(fn: () => void): () => void {
  open = fn;
  doubleTap = createDoubleTap();
  return () => { if (open === fn) open = null; };
}

/** Bubbles call this as the finger lifts; the list hears about the same touch right after. */
export const messageTouched = (): void => { onMessage = true; };

export function listTouchStart(e: Touch): void {
  const { pageX, pageY, touches } = e.nativeEvent;
  onMessage = false;
  down = (touches?.length ?? 1) > 1 ? null : { x: pageX, y: pageY, at: Date.now() };
}

export function listTouchEnd(e: Touch): void {
  // A tap that closes a tray is not the start of a double tap, or the tray would come straight back.
  const closing = !!close;
  tapOutsideTray();
  const { pageX, pageY } = e.nativeEvent;
  const now = Date.now();
  const tapped = !closing && !onMessage && !!down && now - down.at <= TAP_MS && Math.hypot(pageX - down.x, pageY - down.y) <= TAP_REACH;
  down = null;
  onMessage = false;
  if (tapped && doubleTap(pageX, pageY, now)) open?.();
}

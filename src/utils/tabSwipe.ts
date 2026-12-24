/** Decisions for the sideways swipe between the bottom tabs. Pure, and used from the UI thread. */
export const TAB_SWIPE = {
  /** Sideways travel (dp) before the tabs take a drag. */
  activeX: 16,
  /** Vertical travel (dp) that hands the drag to the list for good. */
  failY: 10,
  /** Strip at both screen edges left to the system back gestures. */
  edge: 24,
  /** Release past this share of the width, or faster than `velocity` (dp/s), turns the page. */
  distance: 0.3,
  velocity: 450,
} as const;

/** The tab a released drag lands on: one step at most, never past either end. */
export function swipeTarget(from: number, translationX: number, velocityX: number, width: number, count: number): number {
  'worklet';
  const moved = width > 0 ? -translationX / width : 0; // >0: towards the next tab
  let step = 0;
  if (moved > 0 && (velocityX <= -TAB_SWIPE.velocity || (moved >= TAB_SWIPE.distance && velocityX < TAB_SWIPE.velocity))) step = 1;
  else if (moved < 0 && (velocityX >= TAB_SWIPE.velocity || (moved <= -TAB_SWIPE.distance && velocityX > -TAB_SWIPE.velocity))) step = -1;
  return Math.min(count - 1, Math.max(0, from + step));
}

/** Where the row of pages sits during a drag that began on page `from` (no overscroll). */
export function dragOffset(from: number, translationX: number, width: number, count: number): number {
  'worklet';
  const lo = -Math.min(count - 1, from + 1) * width;
  const hi = -Math.max(0, from - 1) * width;
  return Math.min(hi, Math.max(lo, -from * width + translationX));
}

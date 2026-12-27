/** The rules of swiping through photos and videos. Run on the UI thread, so each one is a worklet. */

/**
 * Where a sideways swipe ends: the index to show, or 'close' when it goes on past the first or last one.
 * `dx` is how far the finger has moved (left is negative), `vx` the speed on release.
 */
export function settlePage(index: number, count: number, dx: number, vx: number, width: number): number | 'close' {
  'worklet';
  const flung = Math.abs(vx) > 550 && Math.sign(vx) === Math.sign(dx);
  // Pulled out, then flicked back: stay.
  const returned = Math.abs(vx) > 550 && Math.sign(vx) !== Math.sign(dx);
  if (dx === 0 || returned || (!flung && Math.abs(dx) < width * 0.3)) return index;
  const next = index + (dx < 0 ? 1 : -1);
  return next < 0 || next >= count ? 'close' : next;
}

/** A pull up or down closes when it is long enough, or a quick flick the same way. */
export function pulledAway(dy: number, vy: number): boolean {
  'worklet';
  return Math.abs(dy) > 120 || (Math.abs(dy) > 24 && Math.abs(vy) > 900 && Math.sign(vy) === Math.sign(dy));
}

/** The size of a w×h picture fitted inside the screen. Unknown size: the screen itself. */
export function fitInside(w: number, h: number, screenW: number, screenH: number): { w: number; h: number } {
  'worklet';
  if (!(w > 0 && h > 0)) return { w: screenW, h: screenH };
  const k = Math.min(screenW / w, screenH / h);
  return { w: w * k, h: h * k };
}

/** How far a zoomed picture may move so its edge never comes inside the screen. */
export function keepInside(at: number, fitted: number, scale: number, screen: number): number {
  'worklet';
  const room = Math.max(0, (fitted * scale - screen) / 2);
  return Math.min(room, Math.max(-room, at));
}

export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60));
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

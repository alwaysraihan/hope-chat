/** Sizes a single row of round call buttons so they never touch. Pure. */
export const CALL_CONTROL_GAP = 10;
const MIN_HIT = 44;

export function callControlLayout(width: number, count: number, maxSize = 64) {
  const n = Math.max(1, count);
  const fit = (margin: number, pad: number) =>
    Math.floor((width - 2 * (margin + pad) - CALL_CONTROL_GAP * (n - 1)) / n);
  let marginH = 6;
  let padH = 8;
  // Narrow phones with six buttons: give up the side margins before the hit target.
  if (fit(marginH, padH) < MIN_HIT) {
    marginH = 0;
    padH = 2;
  }
  const size = Math.max(MIN_HIT, Math.min(maxSize, fit(marginH, padH)));
  return { size, gap: CALL_CONTROL_GAP, marginH, padH };
}

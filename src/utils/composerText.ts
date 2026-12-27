export type Caret = { start: number; end: number };

/** Puts `add` where the caret is (over what is selected), and says where the caret goes. */
export function insertAtCaret(text: string, caret: Caret | null, add: string): { text: string; caret: Caret } {
  const clamp = (n: number) => Math.max(0, Math.min(text.length, n));
  const start = caret ? clamp(Math.min(caret.start, caret.end)) : text.length;
  const end = caret ? clamp(Math.max(caret.start, caret.end)) : text.length;
  const at = start + add.length;
  return { text: text.slice(0, start) + add + text.slice(end), caret: { start: at, end: at } };
}

/** Two quick taps in the same place. */
export function createDoubleTap(gapMs = 300, reach = 24): (x: number, y: number, now?: number) => boolean {
  let last = { x: 0, y: 0, at: -Infinity };
  return (x, y, now = Date.now()) => {
    const hit = now - last.at <= gapMs && Math.hypot(x - last.x, y - last.y) <= reach;
    // A third tap starts over instead of counting as another pair.
    last = { x, y, at: hit ? -Infinity : now };
    return hit;
  };
}

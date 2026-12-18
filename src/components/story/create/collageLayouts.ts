/** Facebook-style story layouts: cells as fractions of a 9:16 canvas. Every layout tiles the canvas exactly. */
export type Cell = { x: number; y: number; w: number; h: number };
export type CollageLayout = { id: string; cells: Cell[] };

const rows = (n: number): Cell[] => Array.from({ length: n }, (_, i) => ({ x: 0, y: i / n, w: 1, h: 1 / n }));
const cols = (n: number): Cell[] => Array.from({ length: n }, (_, i) => ({ x: i / n, y: 0, w: 1 / n, h: 1 }));
const grid = (c: number, r: number): Cell[] => Array.from({ length: c * r }, (_, i) => ({ x: (i % c) / c, y: Math.floor(i / c) / r, w: 1 / c, h: 1 / r }));

export const MAX_COLLAGE_PHOTOS = 6;

const R = (x: number, y: number, w: number, h: number): Cell => ({ x, y, w, h });

/**
 * Every cell keeps a photo-friendly shape on the 9:16 canvas (width:height between 0.45 and 2.6, see cellAspect):
 * no thin full-height strips (two or three columns, a half-width full-height column), which made photos look odd.
 */
export const LAYOUTS: Record<number, CollageLayout[]> = {
  2: [
    { id: '2-rows', cells: rows(2) },
    { id: '2-big-top', cells: [R(0, 0, 1, 0.62), R(0, 0.62, 1, 0.38)] },
    { id: '2-big-bottom', cells: [R(0, 0, 1, 0.38), R(0, 0.38, 1, 0.62)] },
  ],
  3: [
    { id: '3-rows', cells: rows(3) },
    { id: '3-top', cells: [R(0, 0, 1, 0.5), R(0, 0.5, 0.5, 0.5), R(0.5, 0.5, 0.5, 0.5)] },
    { id: '3-bottom', cells: [R(0, 0, 0.5, 0.5), R(0.5, 0, 0.5, 0.5), R(0, 0.5, 1, 0.5)] },
    { id: '3-big-top', cells: [R(0, 0, 1, 0.6), R(0, 0.6, 0.5, 0.4), R(0.5, 0.6, 0.5, 0.4)] },
  ],
  4: [
    { id: '4-grid', cells: grid(2, 2) },
    { id: '4-mid', cells: [R(0, 0, 1, 0.3), R(0, 0.3, 0.5, 0.4), R(0.5, 0.3, 0.5, 0.4), R(0, 0.7, 1, 0.3)] },
    { id: '4-top', cells: [R(0, 0, 1, 0.4), R(0, 0.4, 0.5, 0.3), R(0.5, 0.4, 0.5, 0.3), R(0, 0.7, 1, 0.3)] },
    { id: '4-rows', cells: rows(4) },
  ],
  5: [
    { id: '5-top', cells: [R(0, 0, 1, 0.5), ...grid(2, 2).map((c) => R(c.x, 0.5 + c.y / 2, c.w, c.h / 2))] },
    { id: '5-bottom', cells: [...grid(2, 2).map((c) => R(c.x, c.y / 2, c.w, c.h / 2)), R(0, 0.5, 1, 0.5)] },
    { id: '5-center', cells: [R(0, 0, 0.5, 0.3), R(0.5, 0, 0.5, 0.3), R(0, 0.3, 1, 0.4), R(0, 0.7, 0.5, 0.3), R(0.5, 0.7, 0.5, 0.3)] },
  ],
  6: [
    { id: '6-2x3', cells: grid(2, 3) },
    { id: '6-top', cells: [R(0, 0, 1, 0.4), ...[0, 1].map((i) => R(i / 2, 0.4, 0.5, 0.3)), ...[0, 1, 2].map((i) => R(i / 3, 0.7, 1 / 3, 0.3))] },
    { id: '6-bottom', cells: [...[0, 1, 2].map((i) => R(i / 3, 0, 1 / 3, 0.3)), ...[0, 1].map((i) => R(i / 2, 0.3, 0.5, 0.3)), R(0, 0.6, 1, 0.4)] },
    { id: '6-left', cells: [R(0, 0, 0.6, 0.5), R(0, 0.5, 0.6, 0.5), ...[0, 1, 2, 3].map((i) => R(0.6, i / 4, 0.4, 0.25))] },
  ],
};

/** A cell's real width:height on the 9:16 canvas. */
export const cellAspect = (c: Cell) => (c.w * 9) / (c.h * 16);

export const layoutsFor = (n: number): CollageLayout[] => LAYOUTS[Math.min(MAX_COLLAGE_PHOTOS, Math.max(2, n))] ?? [];

/** Which cell contains a point (in canvas pixels); -1 when none. */
export function cellAt(cells: Cell[], W: number, H: number, px: number, py: number): number {
  // Runs inside the drag gesture on the UI thread, so it must be a worklet (plain loop, no closures).
  'worklet';
  for (let i = 0; i < cells.length; i += 1) {
    const c = cells[i];
    if (px >= c.x * W && px <= (c.x + c.w) * W && py >= c.y * H && py <= (c.y + c.h) * H) return i;
  }
  return -1;
}

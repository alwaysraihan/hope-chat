import { cellAspect, cellAt, LAYOUTS } from '../collageLayouts';

describe('story collage layouts', () => {
  it('every layout has one cell per photo and tiles the canvas exactly (no gaps, no overlap)', () => {
    for (const [n, list] of Object.entries(LAYOUTS)) {
      for (const l of list) {
        expect(l.cells).toHaveLength(Number(n));
        const area = l.cells.reduce((a, c) => a + c.w * c.h, 0);
        expect(area).toBeCloseTo(1, 5);
        for (const c of l.cells) {
          expect(c.x + c.w).toBeLessThanOrEqual(1 + 1e-9);
          expect(c.y + c.h).toBeLessThanOrEqual(1 + 1e-9);
        }
        for (let i = 0; i < l.cells.length; i++)
          for (let j = i + 1; j < l.cells.length; j++) {
            const a = l.cells[i];
            const b = l.cells[j];
            const overlap = a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;
            expect(overlap).toBe(false);
          }
      }
    }
  });
  it('never makes a thin strip: every cell keeps a photo-friendly shape', () => {
    for (const list of Object.values(LAYOUTS)) {
      expect(list.length).toBeGreaterThanOrEqual(3);
      for (const l of list) for (const c of l.cells) {
        expect(cellAspect(c)).toBeGreaterThanOrEqual(0.45);
        expect(cellAspect(c)).toBeLessThanOrEqual(2.6);
      }
    }
  });
  it('finds the cell under a drop point', () => {
    const cells = LAYOUTS[2][0].cells; // one above the other
    expect(cellAt(cells, 200, 400, 100, 100)).toBe(0);
    expect(cellAt(cells, 200, 400, 100, 300)).toBe(1);
    expect(cellAt(cells, 200, 400, 250, 100)).toBe(-1);
  });
});

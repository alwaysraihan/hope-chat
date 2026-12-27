// @ts-nocheck
import * as fs from 'fs';
import * as path from 'path';
import { callControlLayout, CALL_CONTROL_GAP } from '../src/components/call/callControlLayout';

describe('call controls on a small phone', () => {
  it('sizes the buttons from the room the bar really has, not the window', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/components/call/CallControlsBar.tsx'), 'utf8');
    expect(src).toMatch(/onLayout=\{e => setRoom\(/);
    expect(src).toMatch(/Math\.min\(room \|\| width, 520\)/);
  });

  it('keeps a full gap between five buttons in a 308 dp bar (360 dp phone with side padding)', () => {
    const { size, gap, marginH, padH } = callControlLayout(308, 5);
    const used = 5 * size + 4 * gap + 2 * (marginH + padH);
    expect(gap).toBe(CALL_CONTROL_GAP);
    expect(used).toBeLessThanOrEqual(308);
  });
});

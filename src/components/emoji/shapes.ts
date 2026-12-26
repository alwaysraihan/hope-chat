/** The small set of tools every HopeChat emoji is drawn with, in a 64 by 64 box. */
export const INK = '#5A2E0E';
export const HAND = '#FFC83D';
export const HAND_EDGE = '#E8930C';

export const at = (x: number, y: number, s: number, inner: string, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${inner}</g>`;
export const line = (d: string, w = 3, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** A filled shape with a soft darker edge. */
export const fill = (d: string, c: string, edge = c, w = 1.8) => `<path d="${d}" fill="${c}" stroke="${edge}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
export const ball = (x: number, y: number, r: number, c: string, edge = c, ry = r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${c}" stroke="${edge}" stroke-width="1.8"/>`;
export const box = (x: number, y: number, w: number, h: number, r: number, c: string, edge = c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${edge}" stroke-width="1.8"/>`;
export const shine = (x: number, y: number, rx: number, ry: number, turn = 0) => `<ellipse cx="0" cy="0" rx="${rx}" ry="${ry}" fill="#fff" opacity="0.5" transform="translate(${x} ${y}) rotate(${turn})"/>`;
/** The little face that makes a thing one of ours. */
export const kind = (x: number, y: number, s = 1, ink = INK, cheek = '#FF6F91') =>
  at(x, y, s, `<circle cx="-7" cy="0" r="2.300" fill="${ink}"/><circle cx="7" cy="0" r="2.300" fill="${ink}"/><circle cx="-7.700" cy="-.8" r=".8" fill="#fff"/><circle cx="6.300" cy="-.8" r=".8" fill="#fff"/>${line('M-3 2.500Q0 5.800 3 2.500', 1.9, ink)}<ellipse cx="-11" cy="4" rx="2.600" ry="1.700" fill="${cheek}" opacity=".6"/><ellipse cx="11" cy="4" rx="2.600" ry="1.700" fill="${cheek}" opacity=".6"/>`);
/** Fingers, palms and arms: thick strokes that melt into one shape with one edge. */
export const limbs = (parts: [string, number][], c = HAND, edge = HAND_EDGE) =>
  parts.map(([d, w]) => line(d, w + 3.4, edge)).join('') + parts.map(([d, w]) => line(d, w, c)).join('');
export const mirror = (s: string) => s + `<g transform="translate(64 0) scale(-1 1)">${s}</g>`;

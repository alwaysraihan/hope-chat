import type { ScreenEffect } from '../../services/v2/expression';
import { EFFECT_PICTURES, type EffectPicture } from './effectPictures';

/**
 * What flies in each word effect, and when. Pure numbers: EffectPlayer moves the pieces with one clock.
 * Times are milliseconds, distances points. `w` and `h` are the space it plays in, a whole chat or a small preview.
 */
export type Move = 'rise' | 'hang' | 'twinkle' | 'burst' | 'drift' | 'float' | 'popper' | 'rain';
export type Piece = {
  move: Move;
  picture?: EffectPicture;
  /** A flat scrap of paper when there is no picture. */
  color?: string;
  emoji?: string;
  size: number;
  tall: number;
  x: number; y: number;
  /** Speed for a burst, else how far it sways sideways. */
  vx: number; vy: number;
  delay: number; dur: number;
  turn: number;
  /** Side to side rhythm, different for each piece. */
  phase: number;
};

const PAPER = ['#FF4E8C', '#FFC42E', '#2CCB90', '#3FA9FF', '#8B63FF', '#FF9326'];
/** The same spread every time, so an effect always looks composed. 0 to 1. */
const r = (i: number, salt: number) => { const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return v - Math.floor(v); };
const pick = <T,>(list: readonly T[], i: number): T => list[i % list.length]!;
const piece = (move: Move, picture: EffectPicture | undefined, size: number, more: Partial<Piece>): Piece => ({
  move, picture, size, tall: picture ? EFFECT_PICTURES[picture].tall : 0.55, x: 0, y: 0, vx: 0, vy: 0, delay: 0, dur: 3000, turn: 0, phase: 0, ...more,
});

/** Even columns with a little disorder, so pieces neither clump nor line up. */
const across = (i: number, n: number, w: number, size: number) => ((((i * 7) % n) + 0.5 + (r(i, 1) - 0.5) * 0.7) / n) * w - size / 2;

const BUILD: Record<ScreenEffect, (w: number, h: number, k: number, few: boolean) => Piece[]> = {
  balloons: (w, h, k, few) => {
    const n = few ? 7 : 13;
    return Array.from({ length: n }, (_, i) => {
      // Small ones are far away: slower, and drawn first.
      const near = i / n, size = (44 + near * 40) * k;
      return piece('rise', pick(['balloon-sky', 'balloon-pink', 'balloon-gold', 'balloon-violet', 'balloon-heart'] as const, i), size, {
        x: across(i, n, w, size), vx: (8 + r(i, 2) * 14) * k, delay: r(i, 3) * 1100, dur: 4300 - near * 1000 + r(i, 4) * 300, turn: 5 + r(i, 5) * 4, phase: r(i, 6) * 6.28,
      });
    });
  },
  eid: (w, h, k, few) => {
    const hung: [EffectPicture, number, number, number][] = [
      ['star', 0.08, 30, 0.13], ['lantern-teal', 0.24, 56, 0.24], ['moon', 0.5, 112, 0.12], ['lantern-pink', 0.77, 56, 0.27], ['star', 0.93, 26, 0.11],
    ];
    const sky = Array.from({ length: few ? 7 : 16 }, (_, i) => piece('twinkle', i % 4 === 3 ? 'star' : 'twinkle', (12 + r(i, 2) * 16) * k, {
      x: r(i, 1) * (w - 24), y: h * (0.06 + r(i, 7) * (few ? 0.8 : 0.62)), delay: 500 + r(i, 3) * 2300, dur: 1300 + r(i, 4) * 500, turn: 20,
    }));
    return [...sky, ...hung.map(([p, at, size, drop], i) => piece('hang', p, size * k, { x: w * at - (size * k) / 2, y: h * drop, delay: i * 110 + (i === 2 ? 0 : 160), dur: 4300, turn: i === 2 ? 5 : 10, phase: i % 2 ? 1 : -1 }))];
  },
  confetti: (w, h, k, few) => {
    const cone = 84 * k, n = few ? 26 : 64;
    const bits = Array.from({ length: n }, (_, i) => {
      const side = i % 2 ? 1 : -1; // 1 starts at the left corner and flies right
      const kind = i % 9 === 0 ? pick(['streamer-violet', 'streamer-gold', 'streamer-mint'] as const, Math.floor(i / 9)) : i % 11 === 5 ? 'star' as const : undefined;
      const size = (kind ? 16 + r(i, 2) * 8 : 8 + r(i, 2) * 6) * k;
      return piece('burst', kind, size, {
        color: pick(PAPER, i), x: side > 0 ? cone * 0.75 : w - cone * 0.75, y: h - cone * 0.95,
        vx: side * (0.12 + r(i, 3) * 0.82) * w, vy: -(0.55 + r(i, 4) * 0.62) * h, delay: 260 + r(i, 5) * 180, dur: 2700 + r(i, 6) * 500, turn: (r(i, 7) - 0.5) * 900, phase: 2 + r(i, 8) * 5,
      });
    });
    return [...bits, piece('popper', 'popper', cone, { x: 4, y: h - cone * 1.13 - 4, dur: 2100, phase: 1 }), piece('popper', 'popper', cone, { x: w - cone - 4, y: h - cone * 1.13 - 4, dur: 2100, phase: -1 })];
  },
  petals: (w, h, k, few) => {
    const n = few ? 12 : 26;
    return Array.from({ length: n }, (_, i) => {
      const p = pick(['petal-pink', 'petal-red', 'blossom', 'petal-pink', 'petal-gold', 'marigold', 'petal-pink'] as const, i);
      const whole = p === 'blossom' || p === 'marigold', size = (whole ? 26 + r(i, 2) * 14 : 16 + r(i, 2) * 13) * k;
      return piece('drift', p, size, { x: across(i, n, w, size), vx: (18 + r(i, 3) * 26) * k, delay: r(i, 4) * 1700, dur: 3300 + r(i, 5) * 1100, turn: (r(i, 6) - 0.5) * 420, phase: whole ? 0 : 1.5 + r(i, 7) * 2 });
    });
  },
  hearts: (w, h, k, few) => {
    const n = few ? 9 : 18;
    return Array.from({ length: n }, (_, i) => {
      const size = (18 + r(i, 2) * 34) * k;
      return piece('float', pick(['heart-pink', 'heart-soft', 'heart-red'] as const, i), size, { x: across(i, n, w, size), y: h * (0.1 + r(i, 7) * 0.4), vx: (10 + r(i, 3) * 16) * k, delay: r(i, 4) * 1300, dur: 2500 + r(i, 5) * 700, turn: 14, phase: r(i, 6) * 6.28 });
    });
  },
};

const scaleFor = (w: number, h: number) => ({ k: h < 320 ? 0.62 : Math.min(1.25, Math.max(0.9, w / 390)), few: h < 320 });

export function piecesFor(effect: ScreenEffect, w: number, h: number): Piece[] {
  const { k, few } = scaleFor(w, h);
  return BUILD[effect](w, h, k, few);
}

/** A person's own word: their emoji falls once, each piece with its own turn. */
export function rainOf(emoji: string, w: number, h: number): Piece[] {
  const { k, few } = scaleFor(w, h), n = few ? 9 : 18;
  return Array.from({ length: n }, (_, i) => {
    const size = Math.min(40, Math.round((24 + r(i, 2) * 18) * (few ? 0.85 : k)));
    return { move: 'rain' as const, emoji, size, tall: 1, x: across(i, n, w, size), y: 0, vx: (6 + r(i, 3) * 12) * k, vy: 0, delay: r(i, 4) * 1000, dur: 1900 + r(i, 5) * 700, turn: (r(i, 6) - 0.5) * 90, phase: r(i, 7) * 6.28 };
  });
}

/** When the last piece is gone. */
export const lengthOf = (pieces: Piece[]) => pieces.reduce((m, p) => Math.max(m, p.delay + p.dur), 0);

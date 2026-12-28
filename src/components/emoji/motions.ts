/** How a sticker can move. Emoji stay still. */
export type Motion = 'laugh' | 'sob' | 'beat' | 'wave' | 'spin' | 'flicker' | 'breathe' | 'float' | 'shake' | 'pop' | 'drive' | 'nod' | 'swing';

/** One round in milliseconds. */
export const ROUND: Record<Motion, number> = {
  laugh: 520, sob: 420, beat: 900, wave: 700, spin: 2400, flicker: 600, breathe: 2600, float: 2000, shake: 420, pop: 1000, drive: 1300, nod: 800, swing: 1100,
};

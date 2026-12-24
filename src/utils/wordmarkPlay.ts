/** What each tap on the header wordmark does: the move and the burst change from tap to tap. */
export const BRAND_PINK = '#FF4E8C';

export type Burst = {
  move: 'wiggle' | 'jelly' | 'hop';
  particles: { dx: number; dy: number; size: number; shape: 'heart' | 'sparkle' }[];
};

const MOVES: Burst['move'][] = ['wiggle', 'jelly', 'hop'];

export function burstFor(tap: number): Burst {
  const move = MOVES[tap % MOVES.length];
  const count = 5 + (tap % 3);
  const particles = Array.from({ length: count }, (_, i) => {
    const angle = (Math.PI * 2 * i) / count + tap * 0.7;
    const shape: 'heart' | 'sparkle' = tap % 3 === 0 ? 'heart' : tap % 3 === 1 ? 'sparkle' : i % 2 ? 'heart' : 'sparkle';
    // Wider than tall, so the burst follows the shape of the word.
    return { dx: Math.round(Math.cos(angle) * 62), dy: Math.round(Math.sin(angle) * 30), size: 10 + (i % 3) * 2, shape };
  });
  return { move, particles };
}

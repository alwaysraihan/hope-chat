/** Pure helpers for the voice-message player. */

export const WAVE_BARS = 28;
export const SEEK_STEP_MS = 5000;

/** Bar heights (0.2..1) derived from the seed, so a message looks the same on every render. */
export function seededWaveform(seed: string, bars: number = WAVE_BARS): number[] {
  // FNV-1a, then an LCG stream from that hash.
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193) >>> 0;
  }
  return Array.from({ length: bars }, () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return 0.2 + (h / 0x100000000) * 0.8;
  });
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Position under a finger as 0..1. */
export function seekRatio(x: number, width: number): number {
  if (!(width > 0) || !Number.isFinite(x)) return 0;
  return Math.min(1, Math.max(0, x / width));
}

export function clampMs(ms: number, durationMs: number): number {
  return Math.min(Math.max(0, ms), Math.max(0, durationMs));
}

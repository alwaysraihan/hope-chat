/**
 * Ported from Hopenity Application/Utils/musicPlayback.ts: the parts the story viewer / ParallelAudio use.
 */

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** A track an admin paused (copyright) or rejected: it is not played anywhere, and a video that carries it plays silent. */
export function isMusicBlocked(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const status = text((raw as Record<string, any>).status).toUpperCase();
  return status === 'PAUSED' || status === 'REJECTED';
}

export type AudioSyncPlan = { pause: boolean; seekTo: number | null };

/** A gap bigger than this between the music and the video is heard as "out of sync" and corrected. */
export const AUDIO_SYNC_TOLERANCE_SECONDS = 0.35;
/** Never seek more often than this: a seek is itself a small glitch, and progress ticks are coarse. */
export const AUDIO_SEEK_MIN_INTERVAL_MS = 700;

/**
 * Keep a separately played track on the video's clock. The track plays once from the start of the video, so the
 * target position is simply the video's position. Called on every video progress tick.
 */
export function planAudioSync(input: {
  videoTime: number;
  audioTime: number;
  /** Track length in seconds (0 / unknown: never treated as finished). */
  duration: number;
  videoPlaying: boolean;
  lastSeekAtMs: number;
  nowMs: number;
}): AudioSyncPlan {
  const { videoTime, audioTime, duration, videoPlaying, lastSeekAtMs, nowMs } = input;
  if (!videoPlaying) return { pause: true, seekTo: null };
  const target = Math.max(0, videoTime);
  if (duration > 0 && target >= duration - 0.05) return { pause: true, seekTo: null };

  const drift = Math.abs(audioTime - target);
  if (drift > AUDIO_SYNC_TOLERANCE_SECONDS && nowMs - lastSeekAtMs >= AUDIO_SEEK_MIN_INTERVAL_MS) {
    return { pause: false, seekTo: target };
  }
  return { pause: false, seekTo: null };
}

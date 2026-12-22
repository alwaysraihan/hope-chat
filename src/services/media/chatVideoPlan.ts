/**
 * How a chat video is compressed on the phone before it is sent. Pure, so it
 * is unit tested; `chatVideo.ts` does the native work.
 *
 * The server stores chat videos as sent, so whatever leaves the phone is what
 * the other person plays. Re-encoding is generation loss, so a clip that is
 * already small and no bigger than 720p goes as it is. Anything else becomes
 * 720p H.264 at a bitrate that both looks clean and fits the 50 MB limit for
 * its length, like WhatsApp and Messenger.
 */

const MB = 1024 * 1024;

/** The most a chat video may weigh once compressed. The server refuses more. */
export const CHAT_VIDEO_LIMIT_BYTES = 50 * MB;
/** Aimed for, leaving room for the container and a bitrate overshoot. */
export const CHAT_VIDEO_TARGET_BYTES = 46 * MB;
/** Below this, a clip at <= 720p is sent untouched. */
export const SEND_AS_IS_BYTES = 16 * MB;
/** Long edge of the output: 720p. */
export const LONG_EDGE_720 = 1280;
/** Long edge for long clips, where 720p would be starved of bits. */
export const LONG_EDGE_480 = 854;
/** Clean 720p for chat. */
export const MAX_VIDEO_BPS = 3_500_000;
/** Under this a long clip looks better at 480p. */
const BPS_FOR_720 = 1_200_000;
/** Below this nothing watchable fits: the clip is too long for 50 MB. */
export const MIN_VIDEO_BPS = 350_000;
/** Roughly what the encoder spends on audio. */
const AUDIO_BPS = 128_000;
/** Used when the length can't be read. */
const UNKNOWN_LENGTH_BPS = 2_000_000;

export type VideoProbe = {
  fileSizeBytes?: number;
  width?: number;
  height?: number;
  durationSec?: number;
};

export type ChatVideoPlan =
  | { action: 'send_as_is' }
  | { action: 'compress'; maxSize: number; bitrate: number }
  | { action: 'too_long' };

/** Bits per second the video track can use so the whole clip fits the target. */
export function bitrateForLength(durationSec: number, targetBytes = CHAT_VIDEO_TARGET_BYTES): number {
  return Math.floor((targetBytes * 8) / durationSec) - AUDIO_BPS;
}

export function planChatVideo(probe: VideoProbe): ChatVideoPlan {
  const size = Number(probe.fileSizeBytes ?? 0);
  const longEdge = Math.max(Number(probe.width ?? 0), Number(probe.height ?? 0));
  const duration = Number(probe.durationSec ?? 0);
  const smallFrame = longEdge > 0 && longEdge <= LONG_EDGE_720;

  if (size > 0 && size <= SEND_AS_IS_BYTES && (smallFrame || longEdge === 0)) return { action: 'send_as_is' };
  // Already 720p or less and under the limit at a sane bitrate: no point losing quality.
  if (size > 0 && size <= CHAT_VIDEO_LIMIT_BYTES && smallFrame && duration > 0) {
    const bps = (size * 8) / duration;
    if (bps <= MAX_VIDEO_BPS + AUDIO_BPS) return { action: 'send_as_is' };
  }

  if (!(duration > 0)) return { action: 'compress', maxSize: LONG_EDGE_720, bitrate: UNKNOWN_LENGTH_BPS };

  const fit = bitrateForLength(duration);
  // Too long to compress into 50 MB, but the original may already fit: send that.
  if (fit < MIN_VIDEO_BPS) return size > 0 && size <= CHAT_VIDEO_LIMIT_BYTES ? { action: 'send_as_is' } : { action: 'too_long' };
  const bitrate = Math.min(MAX_VIDEO_BPS, fit);
  return { action: 'compress', maxSize: bitrate < BPS_FOR_720 ? LONG_EDGE_480 : LONG_EDGE_720, bitrate };
}

/**
 * A second, smaller pass when the first came out over the limit (encoders
 * overshoot on busy footage). Null when there is nothing smaller worth trying.
 */
export function smallerPass(previous: { maxSize: number; bitrate: number }): { maxSize: number; bitrate: number } | null {
  const bitrate = Math.floor(previous.bitrate * 0.7);
  if (bitrate < MIN_VIDEO_BPS) return null;
  return { maxSize: LONG_EDGE_480, bitrate };
}

/** The longest clip that can still be sent, in whole minutes, for the message. */
export const MAX_CHAT_VIDEO_MINUTES = Math.floor((CHAT_VIDEO_TARGET_BYTES * 8) / (MIN_VIDEO_BPS + AUDIO_BPS) / 60);

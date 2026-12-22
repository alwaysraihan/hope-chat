import { Platform } from 'react-native';
import RNFS from 'react-native-fs';
import { Video, getVideoMetaData } from 'react-native-compressor';
import { CHAT_VIDEO_LIMIT_BYTES, planChatVideo, smallerPass, type VideoProbe } from './chatVideoPlan';

/** Share of a video's send ring that is compression; the upload fills the rest. */
export const CHAT_VIDEO_COMPRESS_SHARE = 0.6;

export type PreparedChatVideo =
  | { status: 'ready'; uri: string; compressed: boolean }
  | { status: 'too_large' }
  | { status: 'cancelled' };

function toFileUri(pathOrUri: string): string {
  if (/^[a-z]+:\/\//i.test(pathOrUri)) return pathOrUri;
  return `file://${pathOrUri}`;
}

async function fileSize(uri: string): Promise<number> {
  if (!/^file:\/\//i.test(uri) && !uri.startsWith('/')) return 0;
  try {
    const st = await RNFS.stat(decodeURIComponent(uri.replace(/^file:\/\//i, '')));
    return Number(st.size ?? 0);
  } catch {
    return 0;
  }
}

async function probe(uri: string, size: number): Promise<VideoProbe> {
  const out: VideoProbe = { fileSizeBytes: size > 0 ? size : undefined };
  try {
    const meta = await getVideoMetaData(uri);
    const width = Number(meta?.width ?? 0);
    const height = Number(meta?.height ?? 0);
    const duration = Number(meta?.duration ?? 0);
    if (width > 0 && height > 0) {
      out.width = width;
      out.height = height;
    }
    // Some devices report milliseconds; no chat clip is a day long in seconds.
    if (duration > 0) out.durationSec = duration > 86_400 ? duration / 1000 : duration;
  } catch {
    // Unreadable: the plan compresses with a safe default.
  }
  return out;
}

/**
 * Makes a picked or recorded video ready to send: compressed on the phone with
 * the hardware encoder (AVFoundation on iOS, MediaCodec on Android) to 720p at
 * a bitrate that fits 50 MB, its GPS and other metadata dropped. A small clip
 * that is already fine goes as it is. Progress runs 0..1; aborting the signal
 * stops the encode.
 */
export async function prepareChatVideo(
  uri: string,
  opts: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<PreparedChatVideo> {
  const source = toFileUri(uri);
  const size = await fileSize(source);
  // Android content:// URIs can't be read by the compressor; the picker hands over file copies anyway.
  if (Platform.OS === 'android' && /^content:\/\//i.test(source)) {
    return size > 0 && size > CHAT_VIDEO_LIMIT_BYTES ? { status: 'too_large' } : { status: 'ready', uri: source, compressed: false };
  }

  const plan = planChatVideo(await probe(source, size));
  if (plan.action === 'too_long') return { status: 'too_large' };
  if (plan.action === 'send_as_is') return { status: 'ready', uri: source, compressed: false };

  let pass: { maxSize: number; bitrate: number } | null = { maxSize: plan.maxSize, bitrate: plan.bitrate };
  let first = true;
  while (pass) {
    if (opts.signal?.aborted) return { status: 'cancelled' };
    let cancellationId: string | null = null;
    const onAbort = () => {
      if (cancellationId) Video.cancelCompression(cancellationId);
    };
    opts.signal?.addEventListener('abort', onAbort);
    try {
      const out = await Video.compress(
        source,
        {
          compressionMethod: 'manual',
          maxSize: pass.maxSize,
          bitrate: pass.bitrate,
          // Never carry the phone's GPS position (or device and dates) into the chat.
          preserveMetadata: false,
          minimumFileSizeForCompress: 0,
          progressDivider: 5,
          getCancellationId: id => {
            cancellationId = id;
          },
        },
        p => opts.onProgress?.(first ? Math.min(1, p) : 1),
      );
      if (opts.signal?.aborted) return { status: 'cancelled' };
      const result = toFileUri(out);
      const outSize = await fileSize(result);
      if (outSize > 0 && outSize <= CHAT_VIDEO_LIMIT_BYTES) return { status: 'ready', uri: result, compressed: true };
      pass = smallerPass(pass);
      first = false;
    } catch {
      if (opts.signal?.aborted) return { status: 'cancelled' };
      // The encoder failed: the original can still go if it fits.
      return size > 0 && size <= CHAT_VIDEO_LIMIT_BYTES ? { status: 'ready', uri: source, compressed: false } : { status: 'too_large' };
    } finally {
      opts.signal?.removeEventListener('abort', onAbort);
    }
  }
  return { status: 'too_large' };
}

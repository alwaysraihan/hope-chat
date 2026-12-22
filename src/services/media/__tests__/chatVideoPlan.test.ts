import {
  CHAT_VIDEO_TARGET_BYTES,
  LONG_EDGE_480,
  LONG_EDGE_720,
  MAX_CHAT_VIDEO_MINUTES,
  MAX_VIDEO_BPS,
  bitrateForLength,
  planChatVideo,
  smallerPass,
} from '../chatVideoPlan';

const MB = 1024 * 1024;

describe('planChatVideo', () => {
  it('sends a small 720p clip as it is', () => {
    expect(planChatVideo({ fileSizeBytes: 8 * MB, width: 1280, height: 720, durationSec: 20 })).toEqual({ action: 'send_as_is' });
  });

  it('compresses a 4K clip to 720p even when small', () => {
    const plan = planChatVideo({ fileSizeBytes: 12 * MB, width: 3840, height: 2160, durationSec: 5 });
    expect(plan).toEqual({ action: 'compress', maxSize: LONG_EDGE_720, bitrate: MAX_VIDEO_BPS });
  });

  it('fits a long 1080p clip under the limit', () => {
    const plan = planChatVideo({ fileSizeBytes: 600 * MB, width: 1920, height: 1080, durationSec: 180 });
    expect(plan.action).toBe('compress');
    if (plan.action !== 'compress') return;
    // Video plus audio for 3 minutes stays under the target.
    expect(((plan.bitrate + 128_000) * 180) / 8).toBeLessThanOrEqual(CHAT_VIDEO_TARGET_BYTES);
  });

  it('drops to 480p when 720p would be starved', () => {
    const plan = planChatVideo({ fileSizeBytes: 900 * MB, width: 1920, height: 1080, durationSec: 8 * 60 });
    expect(plan).toMatchObject({ action: 'compress', maxSize: LONG_EDGE_480 });
  });

  it('refuses a clip too long for 50 MB', () => {
    expect(planChatVideo({ fileSizeBytes: 2000 * MB, width: 1920, height: 1080, durationSec: 30 * 60 })).toEqual({ action: 'too_long' });
    expect(MAX_CHAT_VIDEO_MINUTES).toBeGreaterThanOrEqual(10);
  });

  it('sends a long clip as it is when the original already fits', () => {
    // 15 minutes of 1080p at a low bitrate: too long to re-encode into 50 MB, but it is only 34 MB.
    expect(planChatVideo({ fileSizeBytes: 34 * MB, width: 1920, height: 1080, durationSec: 15 * 60 })).toEqual({ action: 'send_as_is' });
  });

  it('compresses when the length is unknown', () => {
    expect(planChatVideo({ fileSizeBytes: 80 * MB })).toMatchObject({ action: 'compress', maxSize: LONG_EDGE_720 });
  });

  it('re-encodes a high-bitrate 720p clip under the limit', () => {
    // 45 MB in 20 s is 18 Mbps: far above clean 720p.
    expect(planChatVideo({ fileSizeBytes: 45 * MB, width: 1280, height: 720, durationSec: 20 }).action).toBe('compress');
  });
});

describe('smallerPass', () => {
  it('goes to 480p at a lower bitrate, then gives up', () => {
    expect(smallerPass({ maxSize: LONG_EDGE_720, bitrate: 2_000_000 })).toEqual({ maxSize: LONG_EDGE_480, bitrate: 1_400_000 });
    expect(smallerPass({ maxSize: LONG_EDGE_480, bitrate: 400_000 })).toBeNull();
  });
  it('bitrateForLength shrinks with length', () => {
    expect(bitrateForLength(60)).toBeGreaterThan(bitrateForLength(120));
  });
});

/** Ported from Hopenity Story/src/components/StoryVideo. */
/**
 * A story's video. It is drawn over the story's still picture (the viewer keeps that one on screen) and stays unseen
 * until its first real frame is in place, so the picture never goes black in between.
 *
 * Android draws it on a texture, not the default surface: a surface cannot turn, shrink or fade with the story
 * (it stayed flat and lagged behind while the cube turned and while the viewer closed).
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Video, { type VideoRef, ViewType } from 'react-native-video';
import { cachedMedia, dropMedia } from '../../../services/media/mediaCache';

interface Props {
  uri: string;
  /** A still is showing underneath. Without one the video sits on black. */
  hasStill: boolean;
  /** False while the viewer is still opening: only the still shows, so setting up a player cannot stall the opening. */
  canLoad: boolean;
  paused: boolean;
  muted: boolean;
  repeat: boolean;
  videoRef: React.RefObject<VideoRef | null>;
  /** The first frame is on screen (or the video cannot play: duration null). */
  onReady: (durationMs: number | null) => void;
  /** Position in seconds; only passed when something follows the video's clock. */
  onTime?: (seconds: number) => void;
}

const LEGACY_ANDROID = Platform.OS === 'android' && Number(Platform.Version) <= 28;
const BUFFER = LEGACY_ANDROID
  ? { minBufferMs: 2000, maxBufferMs: 8000, bufferForPlaybackMs: 500, bufferForPlaybackAfterRebufferMs: 1000, cacheSizeMB: 20 }
  : { minBufferMs: 2000, maxBufferMs: 8000, bufferForPlaybackMs: 250, bufferForPlaybackAfterRebufferMs: 500, cacheSizeMB: 50 };

export const StoryVideo = memo(
  ({ uri, hasStill, canLoad, paused, muted, repeat, videoRef, onReady, onTime }: Props) => {
    // 0: unseen. 1: seen, over the still. 2: the still is covered (a video of another shape must not show it at the edges).
    const [stage, setStage] = useState<0 | 1 | 2>(0);
    useEffect(() => {
      if (stage !== 1) return undefined;
      const timer = setTimeout(() => setStage(2), 200);
      return () => clearTimeout(timer);
    }, [stage]);
    // The copy on this phone when there is one. Chosen once, so a download that ends now does not restart the video.
    const [streamed, setStreamed] = useState(false);
    const source = useMemo(() => ({ uri: streamed ? uri : cachedMedia(uri), bufferConfig: BUFFER }), [uri, streamed]);
    const durationRef = useRef<number | null>(null);
    const doneRef = useRef(false);
    const ready = useCallback(
      (durationMs: number | null) => {
        if (doneRef.current) return;
        doneRef.current = true;
        onReady(durationMs);
        // The first frame is drawn stretched to the whole screen until the player has laid itself out to the video's
        // shape, so it stays unseen for a moment longer.
        setTimeout(() => setStage(1), 80);
      },
      [onReady]
    );
    return (
      <View style={[StyleSheet.absoluteFill, stage === 2 || !hasStill ? styles.black : null]}>
        {canLoad && uri ? (
          <Video
            ref={videoRef}
            source={source}
            viewType={ViewType.TEXTURE}
            resizeMode="contain"
            style={stage ? StyleSheet.absoluteFill : styles.hidden}
            paused={paused}
            repeat={repeat}
            disableFocus
            ignoreSilentSwitch="ignore"
            muted={muted}
            shutterColor="transparent"
            onLoad={(data) => {
              const ms = Number(data?.duration ?? 0) * 1000;
              durationRef.current = Number.isFinite(ms) && ms > 0 ? Math.max(500, ms) : null;
            }}
            onReadyForDisplay={() => ready(durationRef.current)}
            onProgress={(p) => {
              const t = p?.currentTime;
              if (typeof t !== 'number') return;
              // Some phones never report the first frame; a moving clock means it is there.
              if (t > 0.15) ready(durationRef.current);
              onTime?.(t);
            }}
            onError={() => {
              if (source.uri === uri) return ready(null);
              dropMedia(uri);
              setStreamed(true);
            }}
          />
        ) : null}
      </View>
    );
  }
);
StoryVideo.displayName = 'StoryVideo';

const styles = StyleSheet.create({
  black: { backgroundColor: 'black' },
  // Not 0: Android never gives a fully transparent texture a surface to draw on.
  hidden: { ...StyleSheet.absoluteFill, opacity: 0.01 },
});

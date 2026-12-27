import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import Video, { type OnLoadData, type OnProgressData, type VideoRef } from 'react-native-video';
import { AUDIO_SEEK_MIN_INTERVAL_MS, planAudioSync } from '../../../services/story/musicPlayback';
import { cachedMedia, dropMedia } from '../../../services/media/mediaCache';

type Props = {
  uri: string;
  /** The post is on screen, the screen is focused and the app is in the foreground. */
  active: boolean;
  muted: boolean;
  /**
   * 'loop': plays by itself and repeats (a photo / text post has no clock of its own).
   * 'follow': keeps to a video's clock (see planAudioSync): the raw video plays muted and this plays the track
   * beside it.
   */
  mode: 'loop' | 'follow';
  /** follow: the video's position in seconds (from its onProgress) and whether it is really playing. */
  videoTime?: number;
  videoPlaying?: boolean;
  /** Track length in seconds, when known. */
  duration?: number;
  /** Hold the track (a story pressed and held). Unlike unmounting, resuming continues from the same second. */
  paused?: boolean;
};

/**
 * Ported from Hopenity Ui/Molecules/PostMusic/ParallelAudio. Plays a music track with no picture (an audio-only
 * player). It owns no UI. The player is mounted only while `active`.
 */
export const ParallelAudio = memo(
  ({ uri, active, muted, mode, videoTime = 0, videoPlaying = true, duration = 0, paused = false }: Props) => {
    const playerRef = useRef<VideoRef>(null);
    // The copy on this phone when there is one.
    const [streamed, setStreamed] = useState(false);
    const source = useMemo(() => ({ uri: streamed ? uri : cachedMedia(uri) }), [uri, streamed]);
    const loadedRef = useRef(false);
    const audioTimeRef = useRef(0);
    const lastSeekAtRef = useRef(0);
    const [pausedByPlan, setPausedByPlan] = useState(mode === 'follow');
    const [trackDuration, setTrackDuration] = useState(duration);

    // Reset when the track or the activity changes, so a re-shown post starts the music from its start.
    useEffect(() => {
      loadedRef.current = false;
      audioTimeRef.current = 0;
      lastSeekAtRef.current = 0;
      setPausedByPlan(mode === 'follow');
    }, [uri, active, mode]);

    const seekTo = useCallback((seconds: number) => {
      lastSeekAtRef.current = Date.now();
      audioTimeRef.current = seconds;
      playerRef.current?.seek(seconds);
    }, []);

    // follow: every video tick decides whether the track keeps going, waits, or jumps to the video's position.
    useEffect(() => {
      if (mode !== 'follow' || !active) return;
      const plan = planAudioSync({
        videoTime,
        audioTime: audioTimeRef.current,
        duration: trackDuration,
        videoPlaying,
        lastSeekAtMs: lastSeekAtRef.current,
        nowMs: Date.now(),
      });
      if (plan.seekTo != null && loadedRef.current) seekTo(plan.seekTo);
      setPausedByPlan(plan.pause);
    }, [mode, active, videoTime, videoPlaying, trackDuration, seekTo]);

    const onLoad = useCallback(
      (data: OnLoadData) => {
        loadedRef.current = true;
        if (data?.duration > 0) setTrackDuration(data.duration);
        // The video may already be seconds in when the track finishes loading: catch up at once.
        if (mode === 'follow' && videoTime > 0.3) seekTo(videoTime);
      },
      [mode, videoTime, seekTo],
    );

    const onProgress = useCallback((data: OnProgressData) => {
      audioTimeRef.current = data.currentTime;
    }, []);

    if (!active || !uri) return null;

    return (
      <Video
        ref={playerRef}
        source={source}
        style={styles.hidden}
        paused={paused || (mode === 'follow' ? pausedByPlan : false)}
        muted={muted}
        repeat={mode === 'loop'}
        progressUpdateInterval={Math.min(250, AUDIO_SEEK_MIN_INTERVAL_MS / 2)}
        playInBackground={false}
        playWhenInactive={false}
        // Beside a video the track must not take the audio focus, or the video's own player pauses itself.
        disableFocus={mode === 'follow'}
        onLoad={onLoad}
        onProgress={onProgress}
        onError={() => {
          if (source.uri !== uri) {
            dropMedia(uri);
            setStreamed(true);
          }
          // A track that will not play is simply silent: the post itself is unaffected.
        }}
      />
    );
  },
);

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});

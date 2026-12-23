import { openEncryptedMedia, parseEncryptedMedia } from '../../services/e2ee/encryptedMedia';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
  ActivityIndicator,
  Easing,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import AudioRecorderPlayer from 'react-native-nitro-sound';
import RNFS from 'react-native-fs';
import { themedStyles, colorss } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import { SpeedChip } from '../interactive/VoiceTranscript';
import { Pause, Play } from 'lucide-react-native';
import { SEEK_STEP_MS, WAVE_BARS, clampMs, formatClock, seededWaveform, seekRatio } from './voiceMath';
import { useOpenMessageMenu } from './Reaction';

// Types

interface AudioPlayerProps {
  audioPath: string;
  duration: number;
  remoteUri?: string | null;
  uploading?: boolean;
  createdAt?: Date | number;
  isOwn?: boolean;
  /** Stable message id: seeds the waveform so it never changes between renders. */
  seed?: string;
}

/**
 * The native player is one shared instance. Whoever is using it registers a
 * release callback, so starting a second voice note resets the first one's UI
 * instead of leaving it showing "playing".
 */
let activePlayer: { key: object; release: () => void } | null = null;

const TICK_MS = 100;
const BAR_WIDTH = 3;
const BAR_GAP = 2;

//  Component

const AudioPlayer: React.FC<AudioPlayerProps> = ({
  audioPath,
  duration,
  remoteUri,
  uploading = false,
  createdAt,
  isOwn = false,
  seed,
}) => {
  const c = useColors();
  const openMenu = useOpenMessageMenu();
  const [speed, setSpeed] = useState(1);
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const isPlaying = status === 'playing';
  const [positionMs, setPositionMs] = useState(0);
  const [playerDurationMs, setPlayerDurationMs] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);
  const [waveWidth, setWaveWidth] = useState(WAVE_BARS * (BAR_WIDTH + BAR_GAP) - BAR_GAP);
  const [isLoading, setIsLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState('');
  const [hasError, setHasError] = useState(false);
  const [localFilePath, setLocalFilePath] = useState<string | null>(null);

  const audioRecorderPlayer = useRef(AudioRecorderPlayer);
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const owner = useRef({}).current;
  const positionRef = useRef(0);
  const scrubbingRef = useRef(false);

  const durationMs = duration > 0 ? duration * 1000 : playerDurationMs;

  const waveHeights = useMemo(
    () => seededWaveform(seed || audioPath || remoteUri || String(duration)),
    // A sent message swaps its local path for a URL; the seed (id) keeps the shape.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seed],
  );

  const moveTo = useCallback((ms: number) => {
    positionRef.current = ms;
    setPositionMs(ms);
  }, []);

  //  Validate audio path
  const isValidAudioPath = useCallback((path: string): boolean => {
    if (!path || path.trim() === '' || path === 'Recorder stopped')
      return false;
    if (
      path.startsWith('http://') ||
      path.startsWith('https://') ||
      path.startsWith('file://')
    )
      return true;
    if (Platform.OS === 'android' && path.startsWith('/')) return true;
    if (Platform.OS === 'ios' && /\.(m4a|wav|mp3|aac)/.test(path)) return true;
    return false;
  }, []);

  const checkFileExists = useCallback(
    async (filePath: string): Promise<boolean> => {
      try {
        if (filePath.startsWith('http://') || filePath.startsWith('https://'))
          return true;
        const cleanPath = filePath.startsWith('file://')
          ? filePath.replace('file://', '')
          : filePath;
        return await RNFS.exists(cleanPath);
      } catch {
        return false;
      }
    },
    [],
  );

  //  Resolve audio URL
  useEffect(() => {
    if (parseEncryptedMedia(remoteUri) && !uploading) {
      // Encrypted: the player gets the opened file (set below), never the link.
      setAudioUrl(localFilePath ?? '');
      setHasError(false);
    } else if (remoteUri && !uploading) {
      setAudioUrl(remoteUri);
      setHasError(false);
    } else if (isValidAudioPath(audioPath)) {
      setAudioUrl(audioPath);
      setHasError(false);
    } else {
      setHasError(true);
    }
  }, [audioPath, remoteUri, uploading, isValidAudioPath, localFilePath]);

  //  Download remote audio to cache
  useEffect(() => {
    let isMounted = true;

    const prepareAudio = async () => {
      if (parseEncryptedMedia(remoteUri)) {
        const path = await openEncryptedMedia(remoteUri!).catch(() => null);
        if (isMounted) {
          if (path) setLocalFilePath(`file://${path}`);
          else setHasError(true);
        }
        return;
      }
      if (remoteUri?.startsWith('http')) {
        const fileName =
          remoteUri.split('/').pop() || `audio_${Date.now()}.aac`;
        const localPath = `${RNFS.CachesDirectoryPath}/${fileName}`;
        const exists = await RNFS.exists(localPath);

        if (!exists) {
          try {
            const result = await RNFS.downloadFile({
              fromUrl: remoteUri,
              toFile: localPath,
            }).promise;
            if (result.statusCode !== 200) throw new Error('Download failed');
          } catch {
            return;
          }
        }
        if (isMounted)
          setLocalFilePath(
            localPath.startsWith('file://') ? localPath : `file://${localPath}`,
          );
      } else if (audioPath?.startsWith('file://')) {
        if (isMounted) setLocalFilePath(audioPath);
      }
    };

    prepareAudio();
    return () => {
      isMounted = false;
    };
  }, [remoteUri, audioPath]);

  //  Stop on unmount — only if this bubble owns the player, never someone else's.
  useEffect(
    () => () => {
      if (activePlayer?.key !== owner) return;
      activePlayer = null;
      try {
        audioRecorderPlayer.current.removePlayBackListener();
        void audioRecorderPlayer.current.stopPlayer().catch(() => {});
      } catch {}
    },
    [owner],
  );

  //  Progress glides between player ticks instead of jumping.
  const shownRatio = scrub ?? (durationMs > 0 ? Math.min(positionMs / durationMs, 1) : 0);
  useEffect(() => {
    Animated.timing(progressAnimation, {
      toValue: shownRatio,
      duration: isPlaying && scrub === null ? TICK_MS : 0,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
  }, [shownRatio, isPlaying, scrub, progressAnimation]);

  //  Playback
  const finish = () => {
    if (activePlayer?.key === owner) activePlayer = null;
    try {
      audioRecorderPlayer.current.removePlayBackListener();
      void audioRecorderPlayer.current.stopPlayer().catch(() => {});
    } catch {}
    setStatus('idle');
    moveTo(0);
  };

  const startAudio = async () => {
    if (hasError) return;
    const player = audioRecorderPlayer.current;
    if (status === 'paused' && activePlayer?.key === owner) {
      try {
        await player.resumePlayer();
        setStatus('playing');
      } catch {
        finish();
      }
      return;
    }
    const fileToPlay = localFilePath || audioUrl;
    if (!(await checkFileExists(fileToPlay))) {
      setHasError(true);
      return;
    }

    setIsLoading(true);
    try {
      activePlayer?.release();
      activePlayer = { key: owner, release: () => { setStatus('idle'); } };
      try {
        player.removePlayBackListener();
        await player.stopPlayer();
      } catch {}
      player.setSubscriptionDuration(TICK_MS / 1000); // the library takes seconds
      const resumeFrom = positionRef.current;
      // Added first: a tick that finds no listener stops the updates for good.
      player.addPlayBackListener(e => {
        if (e.duration > 0) setPlayerDurationMs(e.duration);
        if (!scrubbingRef.current) moveTo(e.currentPosition);
        if (e.duration > 0 && e.currentPosition >= e.duration) finish();
      });
      await player.startPlayer(fileToPlay);
      if (resumeFrom > 0) await player.seekToPlayer(resumeFrom).catch(() => {});
      setStatus('playing');
      if (speed !== 1) await player.setPlaybackSpeed(speed).catch(() => {});
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const pauseAudio = async () => {
    try {
      await audioRecorderPlayer.current.pausePlayer();
      setStatus('paused');
    } catch {
      finish();
    }
  };

  const seekTo = (ms: number) => {
    if (durationMs <= 0) return;
    const target = clampMs(ms, durationMs);
    moveTo(target);
    // Not loaded yet: the position is applied when playback starts.
    if (activePlayer?.key === owner && status !== 'idle') {
      void audioRecorderPlayer.current.seekToPlayer(target).catch(() => {});
    }
  };

  const changeSpeed = (next: number) => {
    setSpeed(next);
    if (isPlaying) audioRecorderPlayer.current.setPlaybackSpeed(next).catch(() => {});
  };

  const togglePlayPause = () => {
    if (isLoading) return;
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.9,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
    ]).start();
    isPlaying ? pauseAudio() : startAudio();
  };

  // Tap to seek, drag to scrub. These are gesture-handler gestures (not a JS
  // PanResponder) because the row's swipe-to-reply is native and would steal the
  // drag; a smaller activation distance lets the waveform win.
  const scrubTo = (x: number) => setScrub(seekRatio(x, waveWidth));
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-4, 4])
    .failOffsetY([-10, 10])
    .onStart(e => {
      scrubbingRef.current = true;
      scrubTo(e.x);
    })
    .onUpdate(e => scrubTo(e.x))
    .onEnd(e => seekTo(seekRatio(e.x, waveWidth) * durationMs))
    .onFinalize(() => {
      scrubbingRef.current = false;
      setScrub(null);
    });
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e, success) => {
      if (success) seekTo(seekRatio(e.x, waveWidth) * durationMs);
    });

  //  Formatters
  const formatMessageTime = (date: Date | number): string => {
    const d = new Date(date);
    const diffH = (Date.now() - d.getTime()) / 3_600_000;
    if (diffH < 24)
      return d.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    if (diffH < 48) return 'Yesterday';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  //  Theme colours
  const colors = isOwn
    ? { bg: c.bubbleOut, bar: 'rgba(255,255,255,0.45)', barPlayed: '#FFFFFF', time: '#FFFFFF', btn: '#FFFFFF', icon: c.bubbleOut }
    : { bg: c.surface2, bar: c.textTertiary, barPlayed: c.primary, time: c.textSecondary, btn: c.primaryStrong, icon: '#FFFFFF' };

  const bars = (color: string) =>
    waveHeights.map((h, i) => (
      <View key={i} style={[styles.bar, { height: 4 + h * 24, backgroundColor: color }]} />
    ));
  const elapsed = formatClock(scrub !== null ? scrub * durationMs : positionMs);
  const total = formatClock(durationMs);

  //  Uploading state
  if (uploading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="small" color={colors.barPlayed} />
        <Text style={[styles.statusText, { color: colors.time }]}>
          Sending…
        </Text>
      </View>
    );
  }

  //  Error state
  if (hasError) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <Text style={[styles.statusText, { color: colors.time }]}>
          Audio unavailable
        </Text>
      </View>
    );
  }

  //  Normal state
  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <TouchableOpacity
          style={[styles.playBtn, { backgroundColor: colors.btn }]}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause voice message' : 'Play voice message'}
          onPress={togglePlayPause}
          onLongPress={openMenu ?? undefined}
          delayLongPress={350}
          disabled={isLoading}
          activeOpacity={0.8}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={colors.icon} />
          ) : isPlaying ? (
            <Pause size={20} style={styles.playIcon} color={colors.icon} />
          ) : (
            <Play size={20} style={styles.playIcon} color={colors.icon} />
          )}
        </TouchableOpacity>
      </Animated.View>

      <View style={styles.waveformContainer}>
        <GestureDetector gesture={Gesture.Race(pan, tap)}>
          <View
            style={styles.waveformHit}
            collapsable={false}
            onLayout={e => setWaveWidth(e.nativeEvent.layout.width)}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Voice message position"
            accessibilityValue={{ text: `${elapsed} of ${total}` }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={e => {
              const step = e.nativeEvent.actionName === 'increment' ? SEEK_STEP_MS : -SEEK_STEP_MS;
              seekTo(positionRef.current + step);
            }}
          >
            <View style={styles.waveform}>{bars(colors.bar)}</View>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.played,
                { width: progressAnimation.interpolate({ inputRange: [0, 1], outputRange: [0, waveWidth] }) },
              ]}
            >
              <View style={[styles.waveform, { width: waveWidth }]}>{bars(colors.barPlayed)}</View>
            </Animated.View>
          </View>
        </GestureDetector>
        <View style={styles.metaRow}>
          <Text style={[styles.durationText, { color: colors.time }]}>
            {durationMs > 0 ? `${elapsed} / ${total}` : elapsed}
          </Text>
          {createdAt && (
            <Text style={[styles.timeText, { color: colors.time }]}>
              {formatMessageTime(createdAt)}
            </Text>
          )}
        </View>
      </View>
      {isPlaying || speed !== 1 ? <SpeedChip speed={speed} onChange={changeSpeed} /> : null}
    </View>
  );
};

export default React.memo(AudioPlayer);

//  Styles

const styles = themedStyles(() => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 220,
    maxWidth: 280,
    gap: 10,
  },
  playBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playIcon: {
    color: colorss.white,
    fontSize: 15,
    marginLeft: 2,
  },
  // Never shrinks: the bubble grows when the speed button shows, so nothing overlaps.
  waveformContainer: {
    flexGrow: 1,
    flexShrink: 0,
    gap: 4,
  },
  waveform: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    gap: BAR_GAP,
  },
  waveformHit: {
    alignSelf: 'flex-start',
    height: 44,
    justifyContent: 'center',
  },
  played: {
    position: 'absolute',
    left: 0,
    top: 6,
    overflow: 'hidden',
  },
  bar: {
    width: BAR_WIDTH,
    borderRadius: 2,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  durationText: {
    fontSize: 11,
    fontWeight: '500',
  },
  timeText: {
    fontSize: 11,
  },
  statusText: {
    fontSize: 13,
    marginLeft: 8,
    fontStyle: 'italic',
  },
}));

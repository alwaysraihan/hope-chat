import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
  ActivityIndicator,
} from 'react-native';
import AudioRecorderPlayer from 'react-native-nitro-sound';
import RNFS from 'react-native-fs';
import { themedStyles, colorss } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import { SpeedChip } from '../interactive/VoiceTranscript';
import { Pause, Play } from 'lucide-react-native';

// Types

interface AudioPlayerProps {
  audioPath: string;
  duration: number;
  remoteUri?: string | null;
  uploading?: boolean;
  createdAt?: Date | number;
  isOwn?: boolean;
}

//  Constants

const BARS = 28;

//  Component

const AudioPlayer: React.FC<AudioPlayerProps> = ({
  audioPath,
  duration,
  remoteUri,
  uploading = false,
  createdAt,
  isOwn = false,
}) => {
  const c = useColors();
  const [speed, setSpeed] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState('');
  const [hasError, setHasError] = useState(false);
  const [localFilePath, setLocalFilePath] = useState<string | null>(null);

  const audioRecorderPlayer = useRef(AudioRecorderPlayer);
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const waveHeights = useRef<number[]>(
    Array.from({ length: BARS }, () => 0.2 + Math.random() * 0.8),
  ).current;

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
    if (remoteUri && !uploading) {
      setAudioUrl(remoteUri);
      setHasError(false);
    } else if (isValidAudioPath(audioPath)) {
      setAudioUrl(audioPath);
      setHasError(false);
    } else {
      setHasError(true);
    }
  }, [audioPath, remoteUri, uploading, isValidAudioPath]);

  //  Download remote audio to cache
  useEffect(() => {
    let isMounted = true;

    const prepareAudio = async () => {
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

  //  Stop on unmount
  useEffect(
    () => () => {
      stopAudio();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  //  Playback
  const startAudio = async () => {
    if (hasError || isPlaying) return;
    const fileToPlay = localFilePath || audioUrl;
    if (!(await checkFileExists(fileToPlay))) {
      setHasError(true);
      return;
    }

    setIsLoading(true);
    try {
      await audioRecorderPlayer.current.startPlayer(fileToPlay);
      audioRecorderPlayer.current.addPlayBackListener(e => {
        setCurrentTime(e.currentPosition / 1000);
        const progress = duration > 0 ? e.currentPosition / 1000 / duration : 0;
        Animated.timing(progressAnimation, {
          toValue: Math.min(progress, 1),
          duration: 100,
          useNativeDriver: false,
        }).start();
        if (e.currentPosition >= e.duration) stopAudio();
      });
      setIsPlaying(true);
      if (speed !== 1) await audioRecorderPlayer.current.setPlaybackSpeed(speed).catch(() => {});
    } catch {
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const stopAudio = async () => {
    try {
      await audioRecorderPlayer.current.stopPlayer();
      audioRecorderPlayer.current.removePlayBackListener();
    } catch {}
    setIsPlaying(false);
    setCurrentTime(0);
    Animated.timing(progressAnimation, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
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
    isPlaying ? stopAudio() : startAudio();
  };

  //  Formatters
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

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

  const playedBars = Math.floor(
    (duration > 0 ? currentTime / duration : 0) * BARS,
  );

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
          accessibilityLabel={isPlaying ? 'Stop voice message' : 'Play voice message'}
          onPress={togglePlayPause}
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
        <View style={styles.waveform}>
          {waveHeights.map((h, i) => (
            <View
              key={i}
              style={[
                styles.bar,
                {
                  height: 4 + h * 24,
                  backgroundColor:
                    i < playedBars ? colors.barPlayed : colors.bar,
                },
              ]}
            />
          ))}
        </View>
        <View style={styles.metaRow}>
          <Text style={[styles.durationText, { color: colors.time }]}>
            {formatTime(isPlaying ? currentTime : duration)}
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
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playIcon: {
    color: colorss.white,
    fontSize: 15,
    marginLeft: 2,
  },
  waveformContainer: {
    flex: 1,
    gap: 4,
  },
  waveform: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    gap: 2,
  },
  bar: {
    width: 3,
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

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import AudioRecorderPlayer, {
  AVEncoderAudioQualityIOSType,
  AudioEncoderAndroidType,
  AudioSourceAndroidType,
  OutputFormatAndroidType,
} from 'react-native-nitro-sound';
import RNFS from 'react-native-fs';
import { Trash2, Pause, Send, Mic } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { checkMicrophonePermission } from '../../utils/permissions';
import { useColors } from '../../context/ThemeContext';
import useKeyboardVisible from '../../hooks/useKeyboardVisible';

//  Types 

interface VoiceRecorderProps {
  onRecordingComplete: (audioPath: string, duration: number) => void;
  onCancel: () => void;
}

//  Constants 

const MIN_DURATION = 2;

//  Component 

const WAVE_BARS = 32;
const BAR_MIN = 4;
const BAR_MAX = 28;
/** Input level in dBFS below which a bar stays flat. */
const SILENCE_DB = -50;
const LEVEL_INTERVAL_MS = 100;
// Used only until the recorder reports a level: heights follow the clock.
const idleHeight = (i: number, t: number) =>
  BAR_MIN + Math.abs(Math.sin((i + 1) * 1.7 + t * 2.3)) * 16;
const barHeight = (db: number) =>
  BAR_MIN + Math.min(1, Math.max(0, 1 - db / SILENCE_DB)) * (BAR_MAX - BAR_MIN);

const VoiceRecorder: React.FC<VoiceRecorderProps> = ({ onRecordingComplete, onCancel }) => {
  const colors = useColors();
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioPath, setAudioPath] = useState('');
  const [initialized, setInitialized] = useState(false);
  /** Newest last; bar heights from the microphone level. */
  const [levels, setLevels] = useState<number[]>([]);
  const lastLevelAtRef = useRef(0);
  const { bottom } = useSafeAreaInsets();
  const isKeyboardVisible = useKeyboardVisible();

  const audioRecorderPlayer = useRef(AudioRecorderPlayer);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Animations
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Mount slide-in
  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideAnim, { toValue: 0, tension: 80, friction: 8, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
  }, []);

  // Pulse while active
  useEffect(() => {
    let loop: Animated.CompositeAnimation;
    if (isRecording && !isPaused) {
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 0, duration: 700, useNativeDriver: true }),
        ]),
      );
      loop.start();
    } else {
      pulseAnim.setValue(0);
    }
    return () => loop?.stop();
  }, [isRecording, isPaused, pulseAnim]);

  const getFilePath = (): string =>
    `${RNFS.CachesDirectoryPath}/voice_${Date.now()}.m4a`;

  //  Start recording
  const startRecording = useCallback(async () => {
    try {
      const hasPermission = await checkMicrophonePermission();
      if (!hasPermission) { onCancel(); return; }

      const filePath = getFilePath();
      const result = await audioRecorderPlayer.current.startRecorder(filePath, {
        AudioEncoderAndroid: AudioEncoderAndroidType.AAC,
        AudioSourceAndroid: AudioSourceAndroidType.MIC,
        AVEncoderAudioQualityKeyIOS: AVEncoderAudioQualityIOSType.high,
        AVNumberOfChannelsKeyIOS: 2,
        AVFormatIDKeyIOS: 'aac',
        OutputFormatAndroid: OutputFormatAndroidType.AAC_ADTS,
      }, true /* metering, for the level bars */);

      if (!result || result === 'Recorder stopped') { onCancel(); return; }

      setIsRecording(true);
      setIsPaused(false);
      setRecordingTime(0);
      setAudioPath(result);
      setInitialized(true);
      audioRecorderPlayer.current.addRecordBackListener?.(e => {
        const db = e.currentMetering;
        const now = Date.now();
        if (typeof db !== 'number' || now - lastLevelAtRef.current < LEVEL_INTERVAL_MS) return;
        lastLevelAtRef.current = now;
        setLevels(prev => [...prev.slice(1 - WAVE_BARS), barHeight(db)]);
      });

      timerRef.current = setInterval(() => setRecordingTime(t => t + 1), 1000);
    } catch {
      onCancel();
    }
  }, [onCancel]);

  useEffect(() => {
    startRecording();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      audioRecorderPlayer.current.removeRecordBackListener?.();
    };
  }, []);

  //  Pause / resume
  const pauseRecording = async () => {
    try {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
      await audioRecorderPlayer.current.pauseRecorder();
      setIsPaused(true);
    } catch {}
  };

  const resumeRecording = async () => {
    try {
      await audioRecorderPlayer.current.resumeRecorder();
      setIsPaused(false);
      timerRef.current = setInterval(() => setRecordingTime(t => t + 1), 1000);
    } catch {}
  };

  //  Send
  const stopAndSend = async () => {
    if (!isRecording || !initialized || recordingTime < MIN_DURATION) return;
    try {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
      const result = await audioRecorderPlayer.current.stopRecorder();
      const finalPath = result && result !== 'Recorder stopped' ? result : audioPath;
      setIsRecording(false);
      setInitialized(false);
      finalPath && finalPath !== 'Recorder stopped'
        ? onRecordingComplete(finalPath, recordingTime)
        : onCancel();
    } catch {
      onCancel();
    }
  };

  //  Cancel
  const cancelRecording = async () => {
    try {
      if (timerRef.current) clearInterval(timerRef.current);
      if (isRecording) await audioRecorderPlayer.current.stopRecorder();
    } catch {}
    onCancel();
  };

  const formatTime = (s: number): string => {
    const m = Math.floor(s / 60);
    return `${m}:${(s % 60).toString().padStart(2, '0')}`;
  };

  const readyToSend = recordingTime >= MIN_DURATION;

  const bars = Array.from({ length: WAVE_BARS }, (_, i) => {
    if (!levels.length) return isPaused ? BAR_MIN : idleHeight(i, recordingTime);
    return levels[levels.length - WAVE_BARS + i] ?? BAR_MIN;
  });

  //  Render
  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: colors.cardBg,
          borderTopColor: colors.hairline,
          paddingBottom: isKeyboardVisible ? 10 : Math.max(10, bottom),
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      {/* Live dot, timer, level bars */}
      <View style={[styles.meter, { backgroundColor: colors.surface }]}>
        <View style={styles.dotBox}>
          <Animated.View
            style={[
              styles.halo,
              {
                backgroundColor: colors.primary,
                opacity: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.08] }),
                transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.2] }) }],
              },
            ]}
          />
          <View style={[styles.recordDot, { backgroundColor: colors.primary, opacity: isPaused ? 0.4 : 1 }]} />
        </View>
        <Text
          style={[styles.timer, { color: colors.textPrimary }]}
          accessibilityLabel={`Recording time ${formatTime(recordingTime)}`}
        >
          {formatTime(recordingTime)}
        </Text>
        <View style={styles.wave} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {bars.map((height, i) => (
            <View
              key={i}
              style={[styles.bar, { height, backgroundColor: colors.primary, opacity: isPaused ? 0.4 : 1 }]}
            />
          ))}
        </View>
      </View>

      {/* Controls: recording is hands-free, so cancel / pause / send are taps */}
      <View style={styles.controls}>
        <TouchableOpacity
          style={[styles.roundBtn, { backgroundColor: colors.surface }]}
          onPress={cancelRecording}
          accessibilityRole="button"
          accessibilityLabel="Cancel recording"
        >
          <Trash2 size={21} color={colors.error} />
        </TouchableOpacity>

        <Text style={[styles.statusLabel, { color: readyToSend ? colors.textSecondary : colors.warning }]} numberOfLines={1}>
          {isPaused ? 'Paused' : readyToSend ? 'Recording…' : `Min ${MIN_DURATION}s`}
        </Text>

        <TouchableOpacity
          style={[styles.roundBtn, { backgroundColor: colors.surface }]}
          onPress={isPaused ? resumeRecording : pauseRecording}
          accessibilityRole="button"
          accessibilityLabel={isPaused ? 'Resume recording' : 'Pause recording'}
        >
          {isPaused
            ? <Mic size={21} color={colors.primary} />
            : <Pause size={20} color={colors.primary} fill={colors.primary} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.sendBtn, { backgroundColor: colors.primary, opacity: readyToSend ? 1 : 0.45 }]}
          onPress={stopAndSend}
          disabled={!readyToSend}
          accessibilityRole="button"
          accessibilityLabel="Send voice message"
          accessibilityState={{ disabled: !readyToSend }}
        >
          <Send size={21} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
};

export default React.memo(VoiceRecorder);

//  Styles 

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  meter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    borderRadius: 24,
    paddingLeft: 10,
    paddingRight: 16,
  },
  dotBox: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 22, height: 22, borderRadius: 11 },
  recordDot: { width: 10, height: 10, borderRadius: 5 },
  timer: {
    fontSize: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    minWidth: 44,
  },
  wave: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: BAR_MAX,
    overflow: 'hidden',
  },
  bar: { width: 3, borderRadius: 2 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusLabel: { flex: 1, fontSize: 13, textAlign: 'center' },
  roundBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

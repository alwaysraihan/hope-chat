import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Platform, StyleSheet, Text, TouchableOpacity, Vibration, View } from 'react-native';
import AudioRecorderPlayer, {
  AVEncoderAudioQualityIOSType,
  AudioEncoderAndroidType,
  AudioSourceAndroidType,
  OutputFormatAndroidType,
} from 'react-native-nitro-sound';
import RNFS from 'react-native-fs';
import { ChevronLeft, ChevronUp, Lock, Mic, Pause, Send, Trash2 } from 'lucide-react-native';

import { checkMicrophonePermission } from '../../utils/permissions';
import { useColors } from '../../context/ThemeContext';
import { Toast } from '../Toast';

/** Shorter than this is a slip of the finger, not a message. */
const MIN_MS = 1000;
const HOLD_MS = 220;
const CANCEL_DX = -110;
const LOCK_DY = -80;

const WAVE_BARS = 40;
const BAR_MIN = 3;
const BAR_MAX = 26;
/** Input level in dBFS below which a bar stays flat. */
const SILENCE_DB = -50;
const LEVEL_INTERVAL_MS = 80;
const barHeight = (db: number) => BAR_MIN + Math.min(1, Math.max(0, 1 - db / SILENCE_DB)) * (BAR_MAX - BAR_MIN);
const formatTime = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
};
// iPhones ignore the length and buzz for half a second, which the microphone would hear.
const tick = () => { if (Platform.OS === 'android') Vibration.vibrate(10); };
const removeFile = (path: string) => {
  if (path) RNFS.unlink(path.replace(/^file:\/\//, '')).catch(() => undefined);
};

export type VoiceRecorderHandle = { send: () => void; cancel: () => void };

/**
 * The mic button: a tap records hands-free; holding records until you let go. While holding, slide
 * left to cancel or up to lock. The button must stay mounted while recording, it owns the finger.
 */
export function useHoldToRecord({ isRecording, start, cancel }: { isRecording: boolean; start: () => void; cancel: () => void }) {
  const dx = useRef(new Animated.Value(0)).current;
  const dy = useRef(new Animated.Value(0)).current;
  const recorder = useRef<VoiceRecorderHandle>(null);
  const [locked, setLocked] = useState(true);
  const live = useRef({ start, cancel, isRecording });
  live.current = { start, cancel, isRecording };
  /** idle: no finger. press: too early to tell. hold: recording under the finger. done: already decided. */
  const phase = useRef<'idle' | 'press' | 'hold' | 'done'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const letGoEarly = useRef(false);

  const startHandsFree = useCallback(() => {
    letGoEarly.current = false;
    setLocked(true);
    live.current.start();
  }, []);

  // Let go before the recorder was on screen (the first permission question does this): stop it.
  useEffect(() => {
    if (!isRecording) {
      dx.setValue(0);
      dy.setValue(0);
    } else if (letGoEarly.current) {
      letGoEarly.current = false;
      live.current.cancel();
    }
  }, [isRecording, dx, dy]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const handlers = useMemo(() => {
    const stopTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
    const lock = () => { phase.current = 'done'; tick(); setLocked(true); };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !live.current.isRecording,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        phase.current = 'press';
        letGoEarly.current = false;
        dx.setValue(0);
        dy.setValue(0);
        stopTimer();
        timer.current = setTimeout(() => {
          phase.current = 'hold';
          setLocked(false);
          tick();
          live.current.start();
        }, HOLD_MS);
      },
      onPanResponderMove: (_e, g) => {
        if (phase.current !== 'hold') return;
        // One direction at a time, so a slanted slide does not do both.
        const sideways = Math.abs(g.dx) > Math.abs(g.dy);
        dx.setValue(sideways ? Math.min(0, Math.max(CANCEL_DX, g.dx)) : 0);
        dy.setValue(sideways ? 0 : Math.min(0, Math.max(LOCK_DY, g.dy)));
        if (sideways && g.dx <= CANCEL_DX) {
          phase.current = 'done';
          tick();
          if (recorder.current) recorder.current.cancel();
          else letGoEarly.current = true;
        } else if (!sideways && g.dy <= LOCK_DY) lock();
      },
      onPanResponderRelease: () => {
        stopTimer();
        const was = phase.current;
        phase.current = 'idle';
        if (was === 'press') startHandsFree();
        else if (was === 'hold') {
          if (recorder.current) recorder.current.send();
          else letGoEarly.current = true;
        }
      },
      // The phone took the touch away (a call, a system sheet): keep what was said, hands-free.
      onPanResponderTerminate: () => {
        stopTimer();
        if (phase.current === 'hold') lock();
        phase.current = 'idle';
      },
    }).panHandlers;
  }, [dx, dy, startHandsFree]);

  return { handlers, recorder, dx, dy, locked, startHandsFree };
}

type Props = {
  /** Hands-free with buttons, or following the finger that holds the mic. */
  locked: boolean;
  dx: Animated.Value;
  dy: Animated.Value;
  onRecordingComplete: (audioPath: string, durationSec: number) => void;
  onCancel: () => void;
};

const VoiceRecorder = forwardRef<VoiceRecorderHandle, Props>(({ locked, dx, dy, onRecordingComplete, onCancel }, ref) => {
  const colors = useColors();
  const [paused, setPaused] = useState(false);
  const [ms, setMs] = useState(0);
  /** Newest last; bar heights from the microphone level. */
  const [levels, setLevels] = useState<number[]>([]);
  const player = useRef(AudioRecorderPlayer).current;
  const path = useRef('');
  /** starting -> on -> over. Only one of send / cancel / leaving the chat may end it. */
  const stage = useRef<'starting' | 'on' | 'over'>('starting');
  const banked = useRef(0);
  const since = useRef(0);
  const elapsed = () => banked.current + (since.current ? Date.now() - since.current : 0);
  const cb = useRef({ onRecordingComplete, onCancel });
  cb.current = { onRecordingComplete, onCancel };

  const pulse = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(0)).current;

  const end = useCallback(async (): Promise<string> => {
    const wasOn = stage.current === 'on';
    stage.current = 'over';
    player.removeRecordBackListener?.();
    if (!wasOn) return '';
    const result = await player.stopRecorder().catch(() => '');
    return result && result !== 'Recorder stopped' ? result : path.current;
  }, [player]);

  const cancel = useCallback(async () => {
    if (stage.current === 'over') return;
    cb.current.onCancel();
    removeFile(await end());
  }, [end]);

  const send = useCallback(async () => {
    if (stage.current === 'over') return;
    const length = elapsed();
    if (stage.current === 'starting' || length < MIN_MS) {
      Toast.info('Hold to record, let go to send.');
      void cancel();
      return;
    }
    const file = await end();
    if (file) cb.current.onRecordingComplete(file, Math.max(1, Math.round(length / 1000)));
    else cb.current.onCancel();
  }, [cancel, end]);

  useImperativeHandle(ref, () => ({ send: () => void send(), cancel: () => void cancel() }), [send, cancel]);

  useEffect(() => {
    let lastLevelAt = 0;
    (async () => {
      try {
        if (!(await checkMicrophonePermission())) { void cancel(); return; }
        // Seconds, and shared with playback, so set it every time.
        player.setSubscriptionDuration(LEVEL_INTERVAL_MS / 1000);
        const result = await player.startRecorder(`${RNFS.CachesDirectoryPath}/voice_${Date.now()}.m4a`, {
          AudioEncoderAndroid: AudioEncoderAndroidType.AAC,
          AudioSourceAndroid: AudioSourceAndroidType.MIC,
          AVEncoderAudioQualityKeyIOS: AVEncoderAudioQualityIOSType.high,
          AVNumberOfChannelsKeyIOS: 2,
          AVFormatIDKeyIOS: 'aac',
          OutputFormatAndroid: OutputFormatAndroidType.AAC_ADTS,
        }, true /* metering, for the level bars */);
        // Cancelled, or the chat was closed, while the microphone was still opening.
        if ((stage.current as string) === 'over') {
          await player.stopRecorder().catch(() => undefined);
          removeFile(result);
          return;
        }
        if (!result || result === 'Recorder stopped') { void cancel(); return; }
        path.current = result;
        stage.current = 'on';
        since.current = Date.now();
        AccessibilityInfo.announceForAccessibility('Recording');
        player.addRecordBackListener?.(e => {
          const db = e.currentMetering;
          const now = Date.now();
          if (typeof db !== 'number' || now - lastLevelAt < LEVEL_INTERVAL_MS / 2 || !since.current) return;
          lastLevelAt = now;
          setLevels(prev => [...prev.slice(1 - WAVE_BARS), barHeight(db)]);
        });
      } catch {
        void cancel();
      }
    })();
    const clock = setInterval(() => setMs(elapsed()), 200);
    // Leaving the chat must never leave the microphone on.
    return () => {
      clearInterval(clock);
      if (stage.current !== 'over') void end().then(removeFile);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    Animated.spring(enter, { toValue: 1, tension: 140, friction: 12, useNativeDriver: true }).start();
  }, [enter]);
  useEffect(() => {
    if (paused) { pulse.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [paused, pulse]);

  const togglePause = async () => {
    if (stage.current !== 'on') return;
    try {
      if (paused) {
        await player.resumeRecorder();
        since.current = Date.now();
      } else {
        banked.current = elapsed();
        since.current = 0;
        await player.pauseRecorder();
      }
      setPaused(!paused);
    } catch {
      Toast.error('Could not pause the recording.');
      if (!paused) since.current = Date.now();
    }
  };

  const ready = ms >= MIN_MS;
  const count = locked ? WAVE_BARS : 20;
  const bars = Array.from({ length: count }, (_, i) => levels[levels.length - count + i] ?? BAR_MIN);

  const dot = <Animated.View style={[styles.dot, { backgroundColor: colors.error, opacity: paused ? 0.4 : pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.25] }) }]} />;
  const timer = <Text style={[styles.timer, { color: colors.textPrimary }]} accessibilityLabel={`Recording time ${formatTime(ms)}`}>{formatTime(ms)}</Text>;
  const wave = (
    <View style={styles.wave} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {bars.map((height, i) => (
        <View key={i} style={[styles.bar, { height, backgroundColor: colors.primary, opacity: paused ? 0.4 : 0.35 + (0.65 * (i + 1)) / count }]} />
      ))}
    </View>
  );

  if (!locked) {
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.holdRow]}>
        {dot}
        {timer}
        {wave}
        <Animated.View style={[styles.slide, { opacity: dx.interpolate({ inputRange: [CANCEL_DX, 0], outputRange: [0, 1] }), transform: [{ translateX: dx }] }]}>
          <ChevronLeft size={16} color={colors.textSecondary} />
          <Text style={[styles.slideText, { color: colors.textSecondary }]}>Slide to cancel</Text>
        </Animated.View>
        <View style={styles.micSpot}>
          <Animated.View style={[styles.lockPill, { backgroundColor: colors.cardBg, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
            <Lock size={18} color={colors.textPrimary} />
            <ChevronUp size={16} color={colors.textSecondary} />
          </Animated.View>
          <Animated.View style={{ transform: [{ translateX: dx }, { translateY: dy }, { scale: enter }] }}>
            <Animated.View style={[styles.halo, { backgroundColor: colors.primary, transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1.34] }) }] }]} />
            <View style={[styles.micCircle, { backgroundColor: colors.primary }]}>
              <Mic size={26} color="#FFFFFF" />
            </View>
          </Animated.View>
        </View>
      </View>
    );
  }

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.locked, { opacity: enter }]}>
      <View style={[styles.meter, { backgroundColor: colors.primaryTint }]}>
        {dot}
        {timer}
        {wave}
      </View>
      <View style={styles.controls}>
        <TouchableOpacity style={styles.roundBtn} onPress={() => void cancel()} accessibilityRole="button" accessibilityLabel="Delete recording">
          <Trash2 size={23} color={colors.error} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.pauseBtn, { borderColor: colors.primary }]} onPress={() => void togglePause()} accessibilityRole="button" accessibilityLabel={paused ? 'Resume recording' : 'Pause recording'}>
          {paused ? <Mic size={20} color={colors.primary} /> : <Pause size={18} color={colors.primary} fill={colors.primary} />}
          <Text style={{ color: colors.textPrimary, fontSize: 14.5, fontWeight: '600' }}>{paused ? 'Resume' : 'Pause'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.sendBtn, { backgroundColor: colors.primary, opacity: ready ? 1 : 0.45 }]}
          onPress={() => void send()}
          disabled={!ready}
          accessibilityRole="button"
          accessibilityLabel="Send voice message"
          accessibilityState={{ disabled: !ready }}
        >
          <Send size={21} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
});

export default React.memo(VoiceRecorder);

const styles = StyleSheet.create({
  holdRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 104 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  timer: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 42 },
  wave: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: BAR_MAX, overflow: 'hidden' },
  bar: { width: 3, borderRadius: 2 },
  slide: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  slideText: { fontSize: 13.5 },
  // Over the mic button, which has the quick reaction to its right.
  micSpot: { position: 'absolute', right: 34, top: 0, bottom: 0, width: 56, alignItems: 'center', justifyContent: 'center' },
  micCircle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 56, height: 56, borderRadius: 28, opacity: 0.18 },
  lockPill: {
    position: 'absolute', bottom: 66, width: 44, height: 88, borderRadius: 22, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  locked: { justifyContent: 'space-between' },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, paddingLeft: 16, paddingRight: 16 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roundBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  pauseBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1.5 },
  sendBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});

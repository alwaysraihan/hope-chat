/**
 * The running-call bar, for when someone leaves the call screen to use the app.
 *
 * It wraps the whole navigator and takes its own row at the top, so every screen moves down below it. (It used to lie
 * over the screen and cover the chat header.) While it shows, screens are told the status-bar space is already used.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DeviceEventEmitter,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Mic, MicOff, PhoneOff } from 'lucide-react-native';
import Animated, { FadeInUp, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '../ui';

import { navigationRef } from '../navigation/navigationRef';
import {
  ACTIVE_CALL_STATUS_EVENT,
  ACTIVE_CALL_ENDED_EVENT,
  ACTIVE_CALL_MUTED_EVENT,
  TOGGLE_CALL_MUTE_EVENT,
  type ActiveCallStatusPayload,
} from '../services/livekit/activeCallStatusBus';
import { OPEN_ACTIVE_CALL_EVENT } from '../services/livekit/pendingCallScreenOpen';
import { getActiveCall } from '../services/livekit/activeCallRegistry';
import { useColors } from '../context/ThemeContext';
import { CALL_RED } from './call/CallButton';

const CALL_SCREEN_NAMES = new Set(['VideoCall', 'AudioCall']);

function formatElapsed(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function statusLabel(status: ActiveCallStatusPayload['status'], elapsed: string): string {
  switch (status) {
    case 'connecting':
      return 'Calling…';
    case 'ringing':
      return 'Ringing…';
    case 'reconnecting':
      return 'Reconnecting…';
    case 'connected':
      return elapsed || 'Connected';
  }
}

const CallStatusBanner: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const still = useReducedMotion();
  const [muted, setMuted] = useState(false);
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const [call, setCall] = useState<ActiveCallStatusPayload | null>(null);
  const [onCallScreen, setOnCallScreen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const onStatus = DeviceEventEmitter.addListener(
      ACTIVE_CALL_STATUS_EVENT,
      (payload: ActiveCallStatusPayload) => setCall(payload),
    );
    const onEnded = DeviceEventEmitter.addListener(
      ACTIVE_CALL_ENDED_EVENT,
      ({ liveKitRoom }: { liveKitRoom?: string }) => {
        setCall(prev =>
          prev && (!liveKitRoom || prev.liveKitRoom === liveKitRoom) ? null : prev,
        );
      },
    );
    const onMuted = DeviceEventEmitter.addListener(ACTIVE_CALL_MUTED_EVENT, (v: boolean) => setMuted(v));
    return () => {
      onStatus.remove();
      onMuted.remove();
      onEnded.remove();
    };
  }, []);

  // Hide while the call screen itself is on top — the banner is only for
  // when the user has navigated away from it.
  useEffect(() => {
    const update = () =>
      setOnCallScreen(
        !!navigationRef.getCurrentRoute() &&
          CALL_SCREEN_NAMES.has(navigationRef.getCurrentRoute()!.name),
      );
    update();
    if (!navigationRef.isReady()) return;
    const unsub = navigationRef.addListener('state', update);
    return unsub;
  }, []);

  const connectedAtMsRef = useRef<number | undefined>(undefined);
  connectedAtMsRef.current = call?.connectedAtMs;
  useEffect(() => {
    if (call?.status !== 'connected' || !call.connectedAtMs) {
      setElapsedSec(0);
      return;
    }
    const tick = () =>
      setElapsedSec(Math.max(0, Math.floor((Date.now() - connectedAtMsRef.current!) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [call?.status, call?.connectedAtMs]);

  const onPress = useCallback(() => {
    const active = getActiveCall();
    DeviceEventEmitter.emit(OPEN_ACTIVE_CALL_EVENT, {
      liveKitRoom: call?.liveKitRoom ?? active?.liveKitRoom ?? '',
      callKind: call?.kind ?? active?.kind ?? 'audio',
      displayName: call?.peerName ?? '',
    });
  }, [call]);

  const onHangup = useCallback(() => {
    const active = getActiveCall();
    void active?.end?.();
  }, []);

  const shown = !!call && !onCallScreen;
  const inner = useMemo(() => (shown ? { ...insets, top: 0 } : insets), [shown, insets]);

  return (
    <View style={[styles.fill, { backgroundColor: colors.cardBg }]}>
      {shown && call ? (
        <Animated.View entering={still ? undefined : FadeInUp.duration(220)} style={{ paddingTop: insets.top + 2 }}>
          <View style={[styles.bar, { backgroundColor: colors.primary }]}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={onPress}
              style={styles.main}
              accessibilityRole="button"
              accessibilityLabel={`Return to call with ${call.peerName}, ${statusLabel(call.status, formatElapsed(elapsedSec))}`}
            >
              <View style={styles.ring}>
                <Avatar uri={call.peerAvatarUrl} name={call.peerName} size={34} />
              </View>
              <View style={styles.fill}>
                <Text style={styles.name} numberOfLines={1}>{call.peerName}</Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {statusLabel(call.status, formatElapsed(elapsedSec))} · Tap to return
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => DeviceEventEmitter.emit(TOGGLE_CALL_MUTE_EVENT)}
              style={[styles.round, muted ? styles.white : styles.glass]}
              accessibilityRole="button"
              accessibilityLabel={muted ? 'Unmute' : 'Mute'}
              hitSlop={6}
            >
              {muted ? <MicOff size={18} color="#1B1B1F" /> : <Mic size={18} color="#fff" />}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onHangup}
              style={[styles.round, styles.white]}
              accessibilityRole="button"
              accessibilityLabel="End call"
              hitSlop={6}
            >
              <PhoneOff size={18} color={CALL_RED} />
            </TouchableOpacity>
          </View>
        </Animated.View>
      ) : null}
      <SafeAreaInsetsContext.Provider value={inner}>
        <View style={styles.fill}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 54,
    marginHorizontal: 10,
    marginBottom: 6,
    paddingLeft: 8,
    paddingRight: 9,
    borderRadius: 27,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: '100%' },
  ring: { padding: 2, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.35)' },
  name: { color: '#fff', fontSize: 15, fontWeight: '700' },
  sub: { color: '#fff', fontSize: 12.5, fontWeight: '500', fontVariant: ['tabular-nums'] },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  glass: { backgroundColor: 'rgba(255,255,255,0.24)' },
  white: { backgroundColor: '#fff' },
});

export default CallStatusBanner;

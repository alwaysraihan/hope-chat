import React, { useCallback, useEffect, useRef } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Vibration,
} from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Phone, PhoneOff, Video as VideoIcon } from 'lucide-react-native';

import { useReducedMotion } from 'react-native-reanimated';
import { ScreenBars } from '../ui/ScreenBars';
import CallBackdrop from '../components/call/CallBackdrop';
import CallButton from '../components/call/CallButton';
import { useT } from '../hooks/useT';
import type { RootStackNavigatorParamList } from '../types/navigators';
import {
  startIncomingCallRingtone,
  stopIncomingCallRingtone,
} from '../services/incomingCall/callRingtone';
import { cancelAndroidIncomingCallNotification, cancelAndroidRing } from '../services/incomingCall/androidIncomingCallUi';
import { emitCallOutcome } from '../services/callOutcomeBus';
import {
  endActiveCallForReplacement,
  getActiveCall,
} from '../services/livekit/activeCallRegistry';
import { beginCallTransition } from '../services/callTransitionGuard';
import {
  notifyCallEndedByRoom,
  notifyCallHandledHere,
  notifyPeerCallRejected,
} from '../services/invitePeerToHopeChatCall';
import {
  isCallAnswered,
  isCallCancelled,
  markCallAnswered,
  markCallCancelled,
  wasCallHandledElsewhere,
} from '../services/incomingCall/navigateIncomingCall';
import { store } from '../redux/store';
import { ensureCallPermissions } from '../utils/permissions';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'IncomingCall'>;

const IncomingCallScreen: React.FC<Props> = ({ navigation, route }) => {
  const t = useT();
  const {
    callKind,
    displayName,
    liveKitRoom,
    avatarUrl,
    conversationId,
    callerId,
    autoAccept,
    isGroupCall,
    groupName,
    groupPhotoUrl,
    sentAtMs,
  } = route.params;
  // Group call: the group is the "who", the caller goes in the subtitle.
  const isGroupRing = Boolean(isGroupCall && groupName);
  const titleName = isGroupRing ? (groupName as string) : displayName;
  const ringAvatarUrl = isGroupRing ? (groupPhotoUrl ?? avatarUrl) : avatarUrl;
  const pulse = useRef(new Animated.Value(1)).current;
  const reduceMotion = useReducedMotion();
  const acceptedRef = useRef(false);

  /** Ring for at most this long. Protects against a cancel signal that never
   *  arrives (caller lost network / was force-quit) leaving the phone ringing. */
  const RING_TIMEOUT_MS = 60_000;

  const decline = useCallback(() => {
    if (acceptedRef.current) return;
    acceptedRef.current = true;
    // Any late re-delivery of this invite (socket + FCM both fire) must not
    // start the ring again after the user declined.
    // With this invite's own time, so that a new call right after it still rings.
    if (liveKitRoom) markCallCancelled(liveKitRoom, sentAtMs);
    stopIncomingCallRingtone();
    Vibration.cancel();
    void cancelAndroidIncomingCallNotification();
    // A push copy of this invite can still land after the app is closed.
    cancelAndroidRing(liveKitRoom, sentAtMs, true);
    if (conversationId?.trim() && callerId?.trim()) {
      emitCallOutcome({
        conversationId: conversationId.trim(),
        callKind,
        variant: 'incoming_missed',
        peerUserId: callerId.trim(),
        peerDisplayName: displayName,
      });
    }
    // Tell the backend to cancel the caller's outgoing ring immediately — without
    // this the caller waits up to 60s for the no-answer timeout.
    // Group calls: one member declining must NOT cancel the call — other members
    // can still answer, so only dismiss locally.
    const token = store.getState().auth.token;
    if (isGroupCall) void notifyCallHandledHere({ token, liveKitRoom, outcome: 'declined' });
    // Room-keyed, so a decline still reaches the caller when the invite carried
    // no conversationId. It previously required one, and a payload without it
    // silently skipped this call entirely — the caller then rang for the full
    // 60s no-answer timeout with no idea they had been declined.
    if (token && liveKitRoom && !isGroupCall) {
      void notifyCallEndedByRoom({ token, liveKitRoom });
      // notifyCallEndedByRoom alone doesn't reliably trigger the caller's
      // call_cancelled signal — notifyPeerCallRejected is the endpoint built
      // specifically for that, so the caller's ring stops immediately instead
      // of running the full 60s no-answer timeout.
      if (conversationId?.trim()) {
        void notifyPeerCallRejected({
          token,
          conversationId: conversationId.trim(),
          liveKitRoom,
        });
      }
    }
    navigation.goBack();
  }, [
    navigation,
    callKind,
    conversationId,
    callerId,
    displayName,
    liveKitRoom,
    isGroupCall,
    sentAtMs,
  ]);

  const accept = useCallback(() => {
    // A double tap (or a tap after Decline) must not join twice.
    if (acceptedRef.current) return;
    acceptedRef.current = true;
    stopIncomingCallRingtone();
    Vibration.cancel();
    void cancelAndroidIncomingCallNotification();
    const params = {
      // Group call screens are titled by the group, not the caller.
      displayName: isGroupRing ? (groupName as string) : displayName,
      liveKitRoom,
      avatarUrl: (isGroupRing ? (groupPhotoUrl ?? avatarUrl) : avatarUrl) ?? null,
      conversationId,
      peerUserId: callerId,
      callDirection: 'incoming' as const,
      isGroupCall: isGroupRing || undefined,
    };
    const targetRoute = callKind === 'video' ? 'VideoCall' : 'AudioCall';

    // The caller hung up between the ring and this tap — joining now would
    // drop the user into an empty room that only ends on the 60s timeout.
    if (liveKitRoom && isCallCancelled(liveKitRoom, sentAtMs)) {
      try { navigation.goBack(); } catch { /* already popped */ }
      return;
    }
    // From here on, any late copy of this invite is a duplicate, not a call.
    if (liveKitRoom) markCallAnswered(liveKitRoom, sentAtMs);

    /**
     * Concurrent-call handover: if there's already a LiveKit call alive in another screen, tear
     * it down before joining the new room. Two simultaneous LiveKit rooms on the same client
     * race for the mic/audio session and trip an "already in call"-class error.
     */
    const active = getActiveCall();

    void (async () => {
      // Prompt before joining. Denying here should return the user to where
      // they were rather than dropping them into a room they can't publish to.
      if (!(await ensureCallPermissions(callKind === 'video' ? 'video' : 'audio'))) {
        // Nobody will answer this ring any more: tell the caller instead of leaving them waiting.
        const token = store.getState().auth.token;
        if (isGroupRing) void notifyCallHandledHere({ token, liveKitRoom, outcome: 'declined' });
        else void notifyCallEndedByRoom({ token, liveKitRoom });
        try {
          navigation.goBack();
        } catch {
          /* already popped */
        }
        return;
      }
      void notifyCallHandledHere({
        token: store.getState().auth.token,
        liveKitRoom,
        outcome: 'answered',
      });
      try {
        if (active && active.liveKitRoom !== liveKitRoom) {
          beginCallTransition(800);
          await endActiveCallForReplacement(liveKitRoom);
          // Give native WebRTC + audio session teardown time to settle before the new room joins.
          await new Promise(resolve => setTimeout(resolve, 450));
        }
      } catch (e) {
        if (__DEV__) console.warn('[IncomingCall] end previous call', e);
      }
      try {
        if (active && active.liveKitRoom !== liveKitRoom) {
          /**
           * Reset the stack so the old call screen is gone — leaving it in place would mean
           * the user lands on a stale "Call ended" screen when they hang up the new one.
           */
          navigation.dispatch(
            CommonActions.reset({
              index: 1,
              routes: [
                { name: 'BottomTab' },
                { name: targetRoute, params },
              ],
            }),
          );
        } else {
          navigation.replace(targetRoute, params);
        }
      } catch (e) {
        if (__DEV__) console.warn('[IncomingCall] navigate accept', e);
      }
    })();
  }, [
    navigation,
    displayName,
    liveKitRoom,
    callKind,
    avatarUrl,
    conversationId,
    callerId,
    isGroupRing,
    groupName,
    groupPhotoUrl,
    sentAtMs,
  ]);

  // When the user pressed "Accept" in the notification shade, skip the ringing UI.
  useEffect(() => {
    if (autoAccept) accept();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cancel arrived before this screen mounted (cold start races the cancel push).
  useEffect(() => {
    // With this call's own time: the room name is the same for every call between two people, so
    // without it a call made right after another hung up closed itself before anyone saw it ring.
    if (!liveKitRoom || !isCallCancelled(liveKitRoom, sentAtMs)) return;
    stopIncomingCallRingtone();
    Vibration.cancel();
    void cancelAndroidIncomingCallNotification();
    try { navigation.goBack(); } catch { /* */ }
  }, [liveKitRoom, sentAtMs, navigation]);

  // Stop ringing on our own schedule if no cancel signal ever lands.
  useEffect(() => {
    const t = setTimeout(() => {
      if (acceptedRef.current || isCallAnswered(liveKitRoom, sentAtMs)) return;
      stopIncomingCallRingtone();
      Vibration.cancel();
      void cancelAndroidIncomingCallNotification();
      // `beforeRemove` records the missed-call row, so just leave the screen.
      try { navigation.goBack(); } catch { /* */ }
    }, RING_TIMEOUT_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation]);

  useEffect(() => {
    const startRing = () => {
      void cancelAndroidIncomingCallNotification();
      startIncomingCallRingtone();
      if (Platform.OS === 'android') {
        Vibration.cancel();
        Vibration.vibrate([0, 600, 400, 600, 400, 600], true);
      } else {
        Vibration.vibrate([0, 500, 250, 500, 250, 500]);
      }
    };

    startRing();

    const appSub = AppState.addEventListener('change', state => {
      if (state === 'active' && !acceptedRef.current) {
        startRing();
      }
    });

    return () => {
      appSub.remove();
      stopIncomingCallRingtone();
      Vibration.cancel();
    };
  }, []);

  useEffect(() => {
    const sub = navigation.addListener('beforeRemove', () => {
      // Answered here, on this screen or on the phone's own call screen.
      if (acceptedRef.current || isCallAnswered(liveKitRoom, sentAtMs)) return;
      // Taken on another of this person's devices: not a missed call.
      if (liveKitRoom && wasCallHandledElsewhere(liveKitRoom, sentAtMs)) return;
      if (conversationId?.trim() && callerId?.trim()) {
        emitCallOutcome({
          conversationId: conversationId.trim(),
          callKind,
          variant: 'incoming_missed',
          peerUserId: callerId.trim(),
          peerDisplayName: displayName,
        });
      }
    });
    return sub;
  }, [navigation, callKind, conversationId, callerId, displayName, liveKitRoom, sentAtMs]);

  useEffect(() => {
    // Ring pulse is decoration only: stay still when Reduce Motion is on.
    if (reduceMotion) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.06,
          duration: 820,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 820,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  const Icon = callKind === 'video' ? VideoIcon : Phone;

  return (
    <View style={styles.root}>
      <ScreenBars icons="light" />
      <CallBackdrop avatarUrl={ringAvatarUrl} />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <Animated.View
            style={[styles.avatarRing, { transform: [{ scale: pulse }] }]}
          >
            <View style={styles.avatarWrap}>
              {ringAvatarUrl ? (
                <FastImage
                  source={{ uri: ringAvatarUrl }}
                  style={styles.avatarImage}
                  resizeMode={FastImage.resizeMode.cover}
                />
              ) : (
                <Icon size={64} color={'#FFFFFF'} />
              )}
            </View>
          </Animated.View>
          <Text style={styles.name}>{titleName}</Text>
          {isGroupRing ? (
            <Text style={styles.subtitle}>{`${displayName} started a call in ${groupName}`}</Text>
          ) : null}
          <Text style={styles.small}>
            {callKind === 'video' ? t.incoming_video_call : t.incoming_audio_call}
          </Text>
        </View>

        <View style={styles.actions}>
          <CallButton
            icon={c => <PhoneOff color={c} size={30} />}
            label="Decline"
            tone="end"
            size={72}
            onPress={decline}
            accessibilityLabel={t.decline_call}
          />
          <CallButton
            icon={c => <Icon color={c} size={30} />}
            label="Accept"
            tone="accept"
            size={72}
            onPress={accept}
            accessibilityLabel={t.accept_call}
          />
        </View>
      </SafeAreaView>
    </View>
  );
};

export default IncomingCallScreen;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#14141A',
  },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 40,
    paddingBottom: 36,
  },
  top: {
    alignItems: 'center',
    paddingTop: 80,
  },
  small: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 16,
    marginTop: 4,
  },
  name: {
    color: 'white',
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.6,
    textAlign: 'center',
    marginTop: 26,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 15,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 16,
  },
  avatarRing: {
    borderRadius: 100,
    padding: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  avatarWrap: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
});

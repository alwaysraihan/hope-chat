import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  BackHandler,
  Platform,
  ToastAndroid,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Bluetooth,
  ChevronLeft,
  Headphones,
  Mic,
  MicOff,
  Phone as PhoneIcon,
  UserPlus,
  Video as VideoIcon,
  Volume2,
  PhoneOff,
} from 'lucide-react-native';
import { useCallAudio, type AudioOutputKind } from '../hooks/useCallAudio';
import AudioOutputPickerSheet from '../components/AudioOutputPickerSheet';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StackActions } from '@react-navigation/native';
import { useAppSelector } from '../hooks/redux';
import { store } from '../redux/store';
import { notifyCallEndedByRoom } from '../services/invitePeerToHopeChatCall';
import {
  AudioSession,
  AndroidAudioTypePresets,
  LiveKitRoom,
  useRoomContext,
  useParticipants,
  useLocalParticipant,
  useConnectionState,
  useRemoteParticipants,
} from '@livekit/react-native';
import { ConnectionState } from 'livekit-client';
import { useLiveKitConnectionHints } from '../hooks/useLiveKitConnectionHints';

import { colorss } from '../theme';
import { RootStackNavigatorParamList } from '../types/navigators';
import FastImage from '@d11/react-native-fast-image';
import { IC_PROFILE } from '../assets';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { normalizeChatUserId } from '../utils/chatUserId';
import { CallRoomErrorBoundary } from '../components/CallRoomErrorBoundary';
import {
  LIVEKIT_FALLBACK_ROOM,
  getLiveKitRoomCallOptions,
  liveKitRoomConnectOptions,
} from '../config/livekit';
import { useLiveKitCredentials } from '../hooks/useLiveKitCredentials';
import { useOutgoingCallWithoutConnect } from '../hooks/useOutgoingCallWithoutConnect';
import { useSafeSingleNavigationPop } from '../hooks/useSafeSingleNavigationPop';
import { useGracefulRoomLeave } from '../hooks/useGracefulRoomLeave';
import { useLiveKitSessionEnd } from '../hooks/useLiveKitSessionEnd';
import { useOutgoingCallRingback } from '../hooks/useOutgoingCallRingback';
import { useLiveKitAndroidForeground } from '../hooks/useLiveKitAndroidForeground';
import { useCallEndSafetyNet } from '../hooks/useCallEndSafetyNet';
// useOverlayPermissionPrompt removed — SYSTEM_ALERT_WINDOW dropped from manifest.
// Re-add when the floating in-call bubble feature is shipped.
import { registerActiveCall } from '../services/livekit/activeCallRegistry';
import {
  emitActiveCallStatus,
  emitActiveCallEnded,
} from '../services/livekit/activeCallStatusBus';
import { useCallTimer } from '../hooks/useCallTimer';
import {
  sendCallModeChange,
  subscribeCallModeChanges,
} from '../services/livekit/callModeBus';
import {
  sendCallHangup,
  subscribeCallHangup,
} from '../services/livekit/callHangupBus';
import {
  beginCallTransition,
  isCallTransitioning,
} from '../services/callTransitionGuard';
import { callSocket } from '../services/callSocket';
import { leaveGroupCall, notifyGroupCall } from '../services/groupService';
import { AddPeopleModal } from '../components/AddPeopleModal';
import { Toast } from '../components/Toast';
import { navigationRef } from '../navigation/navigationRef';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'AudioCall'>;

// AddPeopleModal is now in src/components/AddPeopleModal.tsx

function AudioCallGate({
  navigation,
  safePop,
  displayName,
  peerAvatarUrl,
  outcomeOpts,
  routeParams,
  onAddPeople,
}: {
  navigation: Props['navigation'];
  safePop: () => void;
  displayName: string;
  peerAvatarUrl?: string | null;
  outcomeOpts: {
    conversationId?: string;
    peerUserId?: string;
    callDirection?: 'outgoing' | 'incoming';
    liveKitRoom?: string;
  };
  routeParams: Props['route']['params'];
  onAddPeople?: () => void;
})
 {
  const room = useRoomContext();
  const cs = useConnectionState(room);
  const { tryEmitOutgoingWithoutConnect } = useOutgoingCallWithoutConnect(
    room,
    navigation as never,
    {
      callDirection: outcomeOpts.callDirection,
      conversationId: outcomeOpts.conversationId,
      peerUserId: outcomeOpts.peerUserId,
      liveKitRoom: outcomeOpts.liveKitRoom,
      callKind: 'audio',
      peerDisplayName: displayName,
    },
  );

  const leaveCall = useGracefulRoomLeave({
    safePop,
    beforeLeave: tryEmitOutgoingWithoutConnect,
  });
  const leaveRef = useRef(leaveCall);
  leaveRef.current = leaveCall;

  /**
   * Android: foreground service + ongoing notification so the call survives minimize.
   *
   * `routeParams.liveKitRoom`, not `room.name` — the LiveKit SDK's Room object
   * does not reliably populate `.name` at connect time, which left the
   * notification's Hang up button and body-tap navigation with an empty room
   * id for the whole call.
   */
  useLiveKitAndroidForeground(room, displayName, 'audio', routeParams?.liveKitRoom, peerAvatarUrl);

  /**
   * Register the current call so a second incoming call (concurrent-call handling) can tear this
   * one down cleanly before joining the new room.
   *
   * NOTE: we register a *silent* disconnect (no safePop) — the IncomingCall accept handler
   * resets the nav stack itself, so calling `navigation.goBack()` here would race with that
   * reset and pop the wrong screen.
   */
  useEffect(() => {
    // `room.name` (the LiveKit SDK's own field), not `routeParams.liveKitRoom` — it
    // does not reliably populate at connect time, which silently skipped this whole
    // effect and meant the call was NEVER added to the active-call registry. That is
    // why the ongoing notification's "return to call" and "hang up" both came up
    // empty-handed: there was nothing registered to find.
    const liveKitRoom = routeParams?.liveKitRoom;
    if (!room || !liveKitRoom) return;
    const silentDisconnect = async () => {
      try {
        // Signal the peer before disconnecting so they end their side without the 30s wait.
        sendCallHangup(room);
        // Also end it server-side. This path runs when the user accepts a SECOND
        // incoming call: the peer of the call being replaced may never see the
        // data-channel signal (their connection can already be gone), and they
        // must not be left in a call whose other side has vanished.
        void notifyCallEndedByRoom({
          token: store.getState().auth.token,
          liveKitRoom,
          reason: (room.remoteParticipants?.size ?? 0) > 0 ? 'hangup' : undefined,
        });
        const lp = room?.localParticipant;
        if (lp) {
          await lp.setScreenShareEnabled(false).catch(() => undefined);
          await lp.setCameraEnabled(false).catch(() => undefined);
          await lp.setMicrophoneEnabled(false).catch(() => undefined);
        }
        await room?.disconnect().catch(() => undefined);
      } catch (e) {
        if (__DEV__) console.warn('[AudioCall] silentDisconnect', e);
      }
    };
    const unregister = registerActiveCall({
      liveKitRoom,
      kind: 'audio',
      leave: silentDisconnect,
      // Remote hang-up must also dismiss this screen, not just drop the room.
      end: () => leaveRef.current(),
      // Lets the ongoing-call notification rebuild this screen after the user
      // backs out of it mid-call.
      screenParams: { ...(routeParams ?? {}), callDirection: 'incoming' },
    });
    return unregister;
  }, [room]);

  /** Peer sent a hangup signal — end the call immediately without the 30s fallback timer.
   *  In a 1:1 call (countRef.current === 1) the only remote hanging up means the call is over.
   *  In a group call (countRef.current > 1) one departure does NOT end the call for everyone else
   *  — the departing participant disconnects from the LiveKit room on their own side and their
   *  track is removed naturally; remaining participants keep talking. */
  useEffect(() => {
    if (!room) return;
    return subscribeCallHangup(room, () => {
      if (countRef.current <= 1) {
        void leaveRef.current();
      }
    });
  }, [room]);

  /** Peer flipped their side to video — mirror it so both sides stay in sync. */
  useEffect(() => {
    if (!room) return;
    return subscribeCallModeChanges(room, msg => {
      if (msg.mode !== 'video') return;
      try {
        beginCallTransition();
        navigation.replace('VideoCall', {
          displayName: routeParams?.displayName ?? displayName,
          liveKitRoom: routeParams?.liveKitRoom,
          avatarUrl: routeParams?.avatarUrl ?? peerAvatarUrl ?? null,
          conversationId: routeParams?.conversationId,
          peerUserId: routeParams?.peerUserId,
          callDirection: routeParams?.callDirection,
        });
      } catch (e) {
        if (__DEV__) console.warn('[AudioCall] mirror mode change', e);
      }
    });
  }, [room, navigation, routeParams, displayName, peerAvatarUrl]);

  /** Local "Switch to video" button — publish to peer, then swap screens. */
  const handleSwitchToVideo = useCallback(async () => {
    try {
      sendCallModeChange(room, 'video');
      /** Give the data channel a tick so the peer receives the mode flip before we tear down. */
      await new Promise(resolve => setTimeout(resolve, 120));
    } catch (e) {
      if (__DEV__) console.warn('[AudioCall] sendCallModeChange', e);
    }
    try {
      beginCallTransition();
      navigation.replace('VideoCall', {
        displayName: routeParams?.displayName ?? displayName,
        liveKitRoom: routeParams?.liveKitRoom,
        avatarUrl: routeParams?.avatarUrl ?? peerAvatarUrl ?? null,
        conversationId: routeParams?.conversationId,
        peerUserId: routeParams?.peerUserId,
        callDirection: routeParams?.callDirection,
      });
    } catch (e) {
      if (__DEV__) console.warn('[AudioCall] navigate VideoCall', e);
    }
  }, [room, navigation, routeParams, displayName, peerAvatarUrl]);

  const remotes = useRemoteParticipants();
  const countRef = useRef(0);
  const csRef = useRef(cs);
  countRef.current = remotes.length;
  csRef.current = cs;
  const outgoing = outcomeOpts.callDirection === 'outgoing';
  const isGroupCallRoute = !!routeParams?.isGroupCall;

  /**
   * Group calls are tracked server-side so the thread can show a "Join call"
   * banner and post the join/leave/ended rows. Leaving has to be reported, or
   * the group keeps offering a call nobody is in.
   */
  const groupThreadId = routeParams?.conversationId;
  useEffect(() => {
    if (!isGroupCallRoute || !groupThreadId) return;
    const token = store.getState().auth.token;
    // Answering the ring joins the call too — without this only the people who
    // pressed the call button counted as participants, so the banner's count was
    // wrong and nobody saw "{name} joined the call" for someone who accepted.
    if (token && routeParams?.callDirection !== 'outgoing') {
      void notifyGroupCall({
        groupId: groupThreadId,
        liveKitRoom: routeParams?.liveKitRoom ?? '',
        callKind: 'audio',
        token,
        displayName,
      }).then(res => {
        // Answered a ring for a call that already has 10 people: leave.
        if (res?.full) {
          Toast.show(res.message, 'error');
          if (navigationRef.isReady() && navigationRef.canGoBack()) navigationRef.goBack();
        }
      });
    }
    return () => {
      const t = store.getState().auth.token;
      if (t) void leaveGroupCall(groupThreadId, t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGroupCallRoute, groupThreadId]);

  // Track whether the callee's device acknowledged the ring — lets caller show
  // "Calling…" → "Ringing…" only when the callee is actually ringing.
  const [peerIsRinging, setPeerIsRinging] = useState(() =>
    callSocket.wasRingingRecently(String(routeParams?.liveKitRoom ?? '')),
  );
  const liveKitRoomName = routeParams?.liveKitRoom ?? '';
  useEffect(() => {
    if (!outgoing || !liveKitRoomName) return;
    return callSocket.onCallRinging(data => {
      if (data.liveKitRoom === liveKitRoomName) setPeerIsRinging(true);
    });
  }, [outgoing, liveKitRoomName]);

  // Drive the in-app "return to call" banner (App.tsx's CallStatusBanner) so
  // minimizing the call (or navigating elsewhere) still shows a WhatsApp-style
  // bar with live status instead of the call silently vanishing from view.
  const connectedAtMsRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!liveKitRoomName || cs === ConnectionState.Disconnected) return;
    const hasRemote = remotes.length > 0;
    if (hasRemote && cs === ConnectionState.Connected && !connectedAtMsRef.current) {
      connectedAtMsRef.current = Date.now();
    }
    const status =
      cs === ConnectionState.Reconnecting
        ? 'reconnecting'
        : hasRemote && cs === ConnectionState.Connected
          ? 'connected'
          : connectedAtMsRef.current
            ? 'reconnecting' // was talking; the peer dropped and may come back
            : outgoing && !peerIsRinging
            ? 'connecting'
            : 'ringing';
    emitActiveCallStatus({
      liveKitRoom: liveKitRoomName,
      kind: 'audio',
      status,
      peerName: routeParams?.displayName ?? displayName,
      peerAvatarUrl: routeParams?.avatarUrl ?? peerAvatarUrl,
      connectedAtMs: connectedAtMsRef.current,
    });
  }, [
    liveKitRoomName,
    cs,
    remotes.length,
    outgoing,
    peerIsRinging,
    routeParams?.displayName,
    routeParams?.avatarUrl,
    displayName,
    peerAvatarUrl,
  ]);
  useEffect(() => {
    if (!liveKitRoomName) return;
    return () => emitActiveCallEnded(liveKitRoomName);
  }, [liveKitRoomName]);

  // If the remote peer drops off mid-call (force-quit, network loss), give a grace
  // period before ending. 1:1 calls use 3 s (brief network hiccup is unlikely to last
  // longer). Group calls use 30 s so a participant can rejoin without dropping everyone.
  const prevRemoteCountRef = useRef(0);
  useEffect(() => {
    const wasConnected = prevRemoteCountRef.current > 0;
    const nowGone = remotes.length === 0;
    prevRemoteCountRef.current = remotes.length;
    // Also arm while Reconnecting: ICE often flickers to this state for a
    // moment right as the peer drops, which previously skipped this effect
    // entirely and left the local user stuck "in call" forever.
    if (
      !wasConnected ||
      !nowGone ||
      (cs !== ConnectionState.Connected && cs !== ConnectionState.Reconnecting)
    )
      return;
    // 1:1 used to give up after 3 s. A peer moving between Wi-Fi and mobile
    // data is fully reconnected by LiveKit — they leave and rejoin the room —
    // which routinely takes longer than that, so calls were being cut a few
    // minutes in, the moment either phone switched networks. A real hang-up
    // still ends instantly via the hangup data message (subscribeCallHangup);
    // this timer only decides how long to wait for a peer who vanished.
    const gracePeriodMs = isGroupCallRoute ? 30_000 : 20_000;
    const t = setTimeout(() => {
      if (countRef.current > 0) return;
      // Peer left — just end. A modal over a call that is already over makes the
      // user dismiss a dialog before they can do anything else.
      void leaveRef.current();
    }, gracePeriodMs);
    return () => clearTimeout(t);
  }, [remotes.length, cs, isGroupCallRoute]);

  const playOutgoingRingback =
    outgoing &&
    cs !== ConnectionState.Disconnected &&
    (cs === ConnectionState.Connecting ||
      cs === ConnectionState.Reconnecting ||
      (cs === ConnectionState.Connected && remotes.length === 0));

  useOutgoingCallRingback(playOutgoingRingback);

  useEffect(() => {
    if (!outgoing) {
      return;
    }
    const t = setTimeout(() => {
      if (countRef.current > 0) return;
      const state = csRef.current;
      try {
        // Outgoing call that was never answered. Worth telling the caller, but as a
        // toast — never a modal that outlives the call screen.
        const note =
          state === ConnectionState.Connected
            ? displayName + " didn't receive your call"
            : 'Could not complete the call';
        if (Platform.OS === 'android') {
          ToastAndroid.show(note, ToastAndroid.LONG);
        }
      } catch { /* */ }
      void leaveRef.current();
    }, 60_000);
    return () => clearTimeout(t);
  }, [outgoing]);

  /**
   * Stuck in CONNECTING — the signal handshake never completed (bad network,
   * expired token, LiveKit unreachable). Without this the screen sits on
   * "Calling…" forever for incoming calls, which have no 60 s answer timer.
   */
  useEffect(() => {
    if (cs !== ConnectionState.Connecting) return;
    const t = setTimeout(() => {
      if (csRef.current !== ConnectionState.Connecting) return;
      try {
        if (Platform.OS === 'android') {
          ToastAndroid.show('Could not connect', ToastAndroid.LONG);
        }
      } catch { /* */ }
      void leaveRef.current();
    }, 30_000);
    return () => clearTimeout(t);
  }, [cs]);

  // If stuck reconnecting for 45 s, give up. (25 s cut in before LiveKit's own
  // retry schedule had finished, ending calls a network handover would have
  // survived.)
  useEffect(() => {
    if (cs !== ConnectionState.Reconnecting) return;
    const t = setTimeout(() => {
      // Connection lost — end silently, same reasoning as above.
      void leaveRef.current();
    }, 45_000);
    return () => clearTimeout(t);
  }, [cs]);

  const onMinimize = useCallback(() => {
    navigation.dispatch(StackActions.push('BottomTab'));
  }, [navigation]);

  if (cs !== ConnectionState.Connected) {
    const label =
      cs === ConnectionState.Connecting
        ? 'Calling…'
        : cs === ConnectionState.Reconnecting
        ? 'Reconnecting… call may resume'
        : cs === ConnectionState.Disconnected
        ? 'Call ended'
        : 'Connecting…';

    return (
      <SafeAreaView style={styles.shell} edges={['top']}>
        <View style={styles.connectingFull}>
          {peerAvatarUrl ? (
            <FastImage
              source={{ uri: peerAvatarUrl }}
              style={styles.connectingAvatar}
              resizeMode={FastImage.resizeMode.cover}
            />
          ) : null}
          <ActivityIndicator color={'white'} size="large" />
          <Text style={styles.connectOverlayText}>{label}</Text>
          <TouchableOpacity
            style={styles.endBtn}
            accessibilityRole="button"
            accessibilityLabel="End call"
            onPress={() => {
              // The room may already be torn down (e.g. this is the post-remote-hangup
              // "Call ended" screen), in which case leaveCall() is a guarded no-op —
              // never let that leave the tap dead. Always attempt to leave the screen too.
              if (cs === ConnectionState.Disconnected) {
                safePop();
              } else {
                void leaveCall();
              }
            }}
          >
            <PhoneOff size={26} color={'white'} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <AudioStage
      safePop={safePop}
      displayName={displayName}
      peerAvatarUrl={peerAvatarUrl}
      tryEmitOutgoingWithoutConnect={tryEmitOutgoingWithoutConnect}
      onSwitchToVideo={handleSwitchToVideo}
      onMinimize={onMinimize}
      onAddPeople={onAddPeople}
      liveKitRoom={routeParams?.liveKitRoom ?? ''}
      isOutgoing={outgoing}
      peerIsRinging={peerIsRinging}
    />
  );
}

function AudioStage({
  safePop,
  displayName,
  peerAvatarUrl,
  tryEmitOutgoingWithoutConnect,
  onSwitchToVideo,
  onMinimize,
  onAddPeople,
  liveKitRoom: _liveKitRoom,
  isOutgoing,
  peerIsRinging,
}: {
  safePop: () => void;
  displayName: string;
  peerAvatarUrl?: string | null;
  tryEmitOutgoingWithoutConnect: () => void;
  onSwitchToVideo: () => void;
  onMinimize: () => void;
  onAddPeople?: () => void;
  liveKitRoom?: string;
  isOutgoing?: boolean;
  peerIsRinging?: boolean;
}) {
  const room = useRoomContext();
  const participants = useParticipants();
  const remotes = useRemoteParticipants();
  const isRinging = remotes.length === 0;
  const isGroupCall = remotes.length > 1;
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  // Default voice calls to the earpiece — matches phone-call expectation.
  // The hook also auto-routes to Bluetooth / wired headphones the moment they
  // connect mid-call.
  const audio = useCallAudio({ preferred: 'earpiece' });
  const [audioPickerOpen, setAudioPickerOpen] = useState(false);
  // Transient in-call banner used as the iOS toast equivalent.
  const [autoSwitchBanner, setAutoSwitchBanner] = useState<string | null>(null);

  const { hint, detail } = useLiveKitConnectionHints(room);
  const timer = useCallTimer(!isRinging);

  const leaveCall = useGracefulRoomLeave({
    safePop,
    beforeLeave: tryEmitOutgoingWithoutConnect,
  });

  // Apply the default route once the audio session is live. The hook will then
  // keep it up to date as devices are plugged in / paired.
  useEffect(() => {
    void audio.select('earpiece');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Show + auto-dismiss the auto-switch banner (the hook fires ToastAndroid for
  // Android; we mirror it inline for iOS and as a stronger affordance).
  useEffect(() => {
    if (!audio.autoSwitchMessage) return;
    setAutoSwitchBanner(audio.autoSwitchMessage);
    const t = setTimeout(() => {
      setAutoSwitchBanner(null);
      audio.clearAutoSwitchMessage();
    }, 2400);
    return () => clearTimeout(t);
  }, [audio.autoSwitchMessage, audio]);

  const onEnd = () => {
    leaveCall();
  };

  const toggleMic = useCallback(() => {
    localParticipant
      .setMicrophoneEnabled(!isMicrophoneEnabled)
      .catch(err => console.warn('[AudioCall] mic toggle', err));
  }, [localParticipant, isMicrophoneEnabled]);

  const openAudioPicker = useCallback(() => {
    setAudioPickerOpen(true);
  }, []);
  const closeAudioPicker = useCallback(() => {
    setAudioPickerOpen(false);
  }, []);
  const onPickAudioOutput = useCallback(
    async (device: { id: AudioOutputKind }) => {
      await audio.select(device.id);
      // Keep the sheet open for `route_picker` (iOS) so the user can see the
      // native picker layered on top; close it for the inline options.
      if (device.id !== 'route_picker') setAudioPickerOpen(false);
    },
    [audio],
  );

  const activeKind = audio.activeId;
  const activeIcon =
    activeKind === 'bluetooth' ? (
      <Bluetooth size={22} color={'white'} />
    ) : activeKind === 'wired' ? (
      <Headphones size={22} color={'white'} />
    ) : activeKind === 'speaker' ? (
      <Volume2 size={22} color={'white'} />
    ) : (
      <PhoneIcon size={22} color={'white'} />
    );
  const activeLabel =
    activeKind === 'bluetooth'
      ? 'Bluetooth'
      : activeKind === 'wired'
      ? 'Headphones'
      : activeKind === 'speaker'
      ? 'Speaker'
      : 'Phone';

  return (
    <SafeAreaView style={styles.shell} edges={['top']}>
      <View style={styles.topBar}>
        {Platform.OS === 'android' ? (
          <TouchableOpacity
            onPress={onMinimize}
            accessibilityRole="button"
            accessibilityLabel="Go to chat list"
          >
            <ChevronLeft size={28} color={'white'} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 28 }} />
        )}
      </View>

      <View style={styles.userInfo}>
        {isGroupCall ? (
          // Multi-participant: show avatar bubbles with names below each
          <View style={styles.groupParticipants}>
            {/* Local participant ("You") always first */}
            <View style={styles.participantItem}>
              <View style={[styles.participantBubble, styles.localBubble]}>
                <Text style={styles.participantInitial}>Y</Text>
              </View>
              <Text style={styles.participantName} numberOfLines={1}>You</Text>
            </View>
            {remotes.slice(0, 4).map(p => (
              <View key={p.identity} style={styles.participantItem}>
                <View style={styles.participantBubble}>
                  <Text style={styles.participantInitial}>
                    {(p.name ?? p.identity ?? '?').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.participantName} numberOfLines={1}>
                  {p.name ?? p.identity ?? '?'}
                </Text>
              </View>
            ))}
            {remotes.length > 4 && (
              <View style={styles.participantItem}>
                <View style={styles.participantBubble}>
                  <Text style={styles.participantInitial}>
                    +{remotes.length - 4}
                  </Text>
                </View>
                <Text style={styles.participantName}>more</Text>
              </View>
            )}
          </View>
        ) : (
          <FastImage
            source={peerAvatarUrl ? { uri: peerAvatarUrl } : IC_PROFILE}
            style={styles.avatar}
          />
        )}
        <Text style={styles.name}>{displayName}</Text>
        <Text style={styles.status}>
          {hint === 'reconnecting' || hint === 'poor_network'
            ? detail || 'Adjusting for your network…'
            : isRinging
            ? (isOutgoing && !peerIsRinging ? 'Calling…' : 'Ringing…')
            : isGroupCall
            ? `${remotes.length + 1} participants · ${timer || 'Connected'}`
            : timer || 'Connected'}
        </Text>
      </View>

      {autoSwitchBanner ? (
        <View pointerEvents="none" style={styles.autoSwitchBanner}>
          <Text style={styles.autoSwitchBannerText}>{autoSwitchBanner}</Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        <View style={styles.actionItem}>
          <TouchableOpacity
            style={[
              styles.actionBtn,
              activeKind === 'speaker' ||
              activeKind === 'bluetooth' ||
              activeKind === 'wired'
                ? styles.actionBtnDim
                : null,
            ]}
            onPress={openAudioPicker}
            accessibilityRole="button"
            accessibilityLabel={`Audio output, currently ${activeLabel}. Tap to choose another.`}
          >
            {activeIcon}
          </TouchableOpacity>
          <Text style={styles.actionLabel} numberOfLines={1}>
            {activeLabel}
          </Text>
        </View>
        <View style={styles.actionItem}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={onSwitchToVideo}
            accessibilityRole="button"
            accessibilityLabel="Switch to video call"
            disabled={isRinging}
          >
            <VideoIcon
              size={22}
              color={isRinging ? 'rgba(255,255,255,0.4)' : 'white'}
            />
          </TouchableOpacity>
          <Text style={styles.actionLabel}>Video</Text>
        </View>
        <View style={styles.actionItem}>
          <TouchableOpacity
            style={[
              styles.actionBtn,
              !isMicrophoneEnabled ? styles.actionBtnDim : null,
            ]}
            onPress={toggleMic}
          >
            {isMicrophoneEnabled ? (
              <Mic size={22} color={'white'} />
            ) : (
              <MicOff size={22} color={'white'} />
            )}
          </TouchableOpacity>
          <Text style={styles.actionLabel}>Mute</Text>
        </View>
        {onAddPeople && !isRinging && (
          <View style={styles.actionItem}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={onAddPeople}
              accessibilityRole="button"
              accessibilityLabel="Add people to call"
            >
              <UserPlus size={22} color={'white'} />
            </TouchableOpacity>
            <Text style={styles.actionLabel}>Add</Text>
          </View>
        )}
        <View style={styles.actionItem}>
          <TouchableOpacity style={styles.endBtn} onPress={onEnd}>
            <PhoneOff size={22} color={'white'} />
          </TouchableOpacity>
          <Text style={styles.actionLabel}>End</Text>
        </View>
      </View>

      <AudioOutputPickerSheet
        visible={audioPickerOpen}
        outputs={audio.outputs}
        onSelect={onPickAudioOutput}
        onClose={closeAudioPicker}
      />
    </SafeAreaView>
  );
}

const AudioCallScreen: React.FC<Props> = ({ navigation, route }) => {
  // AddPeopleModal lives HERE (outside LiveKitRoom / CallRoomErrorBoundary) so
  // any render error inside it cannot propagate into the LiveKit error boundary
  // and falsely show "Voice call error" to the user.
  const [addPeopleVisible, setAddPeopleVisible] = useState(false);

  const rawSafePop = useSafeSingleNavigationPop(navigation as never, route.key);
  // Suppress safePop when we're intentionally swapping call screens (mode switch / call handover).
  const safePop = useCallback(() => {
    // Never drop the pop outright: if it lands inside the transition-guard
    // window, retry once after it clears instead of leaving the "Call ended"
    // screen stuck forever with no automatic way off it.
    if (isCallTransitioning()) {
      setTimeout(() => rawSafePop(), 650);
      return;
    }
    rawSafePop();
  }, [rawSafePop]);

  // Hardware back button navigates to the chat list while keeping the call alive.
  // AudioCallScreen stays mounted (LiveKit connection persists); user can return
  // by pressing back from the chat list or tapping the ongoing notification.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      navigation.dispatch(StackActions.push('BottomTab'));
      return true;
    });
    return () => sub.remove();
  }, [navigation]);
  const { onDisconnected, onError, onEncryptionError, forceEndCallWithAlert } =
    useLiveKitSessionEnd({
      callLabel: 'Voice call',
      safePop,
    });
  const profile = useAppSelector(selectHopenityProfile);
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);
  const liveKitIdentity = useMemo(
    () =>
      normalizeChatUserId(giftedChatUser?._id) ||
      normalizeChatUserId(profile?.userId) ||
      undefined,
    [giftedChatUser?._id, profile?.userId],
  );

  useEffect(() => {
    const run = async () => {
      try {
        await AudioSession.configureAudio({
          android: {
            preferredOutputList: [
              'speaker',
              'bluetooth',
              'headset',
              'earpiece',
            ],
            audioTypeOptions: AndroidAudioTypePresets.communication,
          },
          ios: { defaultOutput: 'speaker' },
        });
        await AudioSession.startAudioSession();
      } catch (e) {
        console.error('[AudioCall] AudioSession', e);
        Alert.alert(
          'Audio',
          e instanceof Error
            ? e.message
            : 'Could not start audio session for this call.',
        );
      }
    };
    void run();
    return () => {
      AudioSession.stopAudioSession().catch(() => undefined);
    };
  }, []);

  const calleeName = useMemo(
    () =>
      route.params?.displayName ??
      route.params?.liveKitRoom ??
      LIVEKIT_FALLBACK_ROOM,
    [route.params?.displayName, route.params?.liveKitRoom],
  );

  const { loading, serverUrl, token, error, reload } = useLiveKitCredentials({
    room: route.params?.liveKitRoom,
    identity: liveKitIdentity,
    displayName: profile?.displayName ?? undefined,
  });
  // Every exit that bypasses the in-room hang-up still tells the other phone.
  useCallEndSafetyNet(route.params?.liveKitRoom);

  return (
    <SafeAreaView style={styles.outer}>
      <View style={styles.container}>
        {loading ? (
          <View style={styles.centerWrap}>
            <ActivityIndicator color={'white'} size="large" />
            <Text style={styles.statusText}>Connecting voice…</Text>
            {/* Cancellable from the first frame — the other phone is already
                ringing, and the safety net cancels it when this screen goes. */}
            <TouchableOpacity
              style={[styles.endBtn, { marginTop: 32 }]}
              onPress={safePop}
              accessibilityRole="button"
              accessibilityLabel="End call"
            >
              <PhoneOff size={26} color={'white'} />
            </TouchableOpacity>
          </View>
        ) : typeof serverUrl === 'string' &&
          serverUrl.length > 0 &&
          typeof token === 'string' &&
          token.length > 0 ? (
          <LiveKitRoom
            key={route.params?.liveKitRoom ?? 'audio-call'}
            serverUrl={serverUrl}
            token={token}
            connect={true}
            audio={true}
            video={false}
            options={getLiveKitRoomCallOptions()}
            connectOptions={liveKitRoomConnectOptions}
            onDisconnected={onDisconnected}
            onError={onError}
            onEncryptionError={onEncryptionError}
            onMediaDeviceFailure={failure => {
              console.warn('[AudioCall] media device', failure);
              forceEndCallWithAlert(
                'Microphone',
                typeof failure === 'string'
                  ? failure
                  : 'Could not access microphone — check permissions and try again.',
              );
            }}
          >
            <CallRoomErrorBoundary title="Voice call error" onClose={safePop}>
              <AudioCallGate
                navigation={navigation}
                safePop={safePop}
                displayName={calleeName}
                peerAvatarUrl={route.params?.avatarUrl}
                routeParams={route.params}
                outcomeOpts={{
                  conversationId: route.params?.conversationId,
                  peerUserId: route.params?.peerUserId,
                  callDirection: route.params?.callDirection,
                  liveKitRoom: route.params?.liveKitRoom,
                }}
                onAddPeople={() => setAddPeopleVisible(true)}
              />
            </CallRoomErrorBoundary>
          </LiveKitRoom>
        ) : (
          <SafeAreaView style={styles.missingWrap}>
            <Text style={styles.missingTitle}>Cannot start voice call</Text>
            <Text style={styles.missingBody}>
              {error ??
                'No LiveKit token or signaling URL — check LIVEKIT_* entries in `.env` and restart Metro.'}
            </Text>
            <TouchableOpacity style={styles.backGhost} onPress={reload}>
              <Text style={styles.backGhostText}>Retry mint</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.backGhost, { marginTop: 12 }]}
              onPress={safePop}
            >
              <Text style={styles.backGhostText}>Close</Text>
            </TouchableOpacity>
          </SafeAreaView>
        )}
      </View>

      {/* AddPeopleModal renders OUTSIDE LiveKitRoom so its render errors never
          propagate into CallRoomErrorBoundary and falsely kill the voice call. */}
      <AddPeopleModal
        visible={addPeopleVisible}
        onClose={() => setAddPeopleVisible(false)}
        liveKitRoom={route.params?.liveKitRoom ?? ''}
        callKind="audio"
        isGroupCall={route.params?.isGroupCall}
        groupId={route.params?.isGroupCall ? route.params?.conversationId : undefined}
      />
    </SafeAreaView>
  );
};

export default AudioCallScreen;

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    backgroundColor: colorss.primaryDark,
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 30,
    backgroundColor: colorss.primaryDark,
  },
  shell: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 8,
  },
  userInfo: {
    alignItems: 'center',
    marginTop: 40,
    flexGrow: 1,
  },
  avatar: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: colorss.primary,
  },
  name: {
    color: 'white',
    fontSize: 24,
    fontWeight: '700',
    marginTop: 16,
  },
  status: {
    color: 'rgba(255,255,255,0.65)',
    marginTop: 6,
    fontSize: 15,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  actions: {
    flexDirection: 'row',
    // Wrap rather than overflow on narrow phones / large font scales.
    flexWrap: 'wrap',
    rowGap: 16,
    justifyContent: 'space-around',
    marginBottom: 40,
    marginHorizontal: 12,
  },
  actionItem: {
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnDim: {
    backgroundColor: 'rgba(255,59,48,0.55)',
  },
  endBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colorss.error,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
  },
  timerText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 15,
    marginTop: 4,
    letterSpacing: 0.5,
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  statusText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 15,
  },
  missingWrap: {
    flex: 1,
    padding: 22,
    justifyContent: 'center',
    backgroundColor: colorss.primaryDark,
  },
  missingTitle: {
    color: 'white',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 10,
  },
  missingBody: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 15,
    lineHeight: 22,
  },
  backGhost: {
    marginTop: 28,
    alignSelf: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  backGhostText: {
    color: 'white',
    fontWeight: '700',
  },
  connectingFull: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 20,
  },
  connectingAvatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  connectOverlayText: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  groupParticipants: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 4,
    paddingHorizontal: 8,
  },
  participantItem: {
    alignItems: 'center',
    width: 64,
    gap: 4,
  },
  participantBubble: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  localBubble: {
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  participantInitial: {
    color: 'white',
    fontSize: 20,
    fontWeight: '700',
  },
  participantName: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
    textAlign: 'center',
  },
  autoSwitchBanner: {
    alignSelf: 'center',
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  autoSwitchBannerText: {
    color: 'white',
    fontSize: 13,
    fontWeight: '600',
  },
});

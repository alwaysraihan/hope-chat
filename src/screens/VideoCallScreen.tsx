import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Dimensions,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Platform,
  BackHandler,
  ToastAndroid,
  NativeModules,
  findNodeHandle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Bluetooth,
  ChevronLeft,
  Flashlight,
  FlashlightOff,
  Headphones,
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  PhoneOff,
  SwitchCamera,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react-native';
import { useCallAudio, type AudioOutputKind } from '../hooks/useCallAudio';
import AudioOutputPickerSheet from '../components/AudioOutputPickerSheet';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { activateKeepAwake, deactivateKeepAwake } from '../utils/keepAwake';
import { StackActions } from '@react-navigation/native';
import { useAppSelector } from '../hooks/redux';
import { store } from '../redux/store';
import { notifyCallEndedByRoom } from '../services/invitePeerToHopeChatCall';
import {
  AudioSession,
  AndroidAudioTypePresets,
  LiveKitRoom,
  VideoTrack,
  useTracks,
  isTrackReference,
  useRoomContext,
  useLocalParticipant,
  useConnectionState,
  useRemoteParticipants,
} from '@livekit/react-native';
import {
  ConnectionState,
  LocalVideoTrack,
  RoomEvent,
  Track,
  type RemoteTrackPublication,
  type RemoteParticipant,
} from 'livekit-client';

import FastImage from '@d11/react-native-fast-image';

import CallButton, { CALL_RED } from '../components/call/CallButton';
import CallHeader from '../components/call/CallHeader';
import CallControlsBar from '../components/call/CallControlsBar';
import ShopCallShowing from '../components/shop/ShopCallShowing';
import ReconnectingPill from '../components/call/ReconnectingPill';
import CallFailedView from '../components/call/CallFailedView';
import CallPermissionView from '../components/call/CallPermissionView';
import {
  deriveCallPhase,
  phaseLabel,
  timerLine,
  isPermissionFailure,
} from '../components/call/callPhase';
import { RootStackNavigatorParamList } from '../types/navigators';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { normalizeChatUserId } from '../utils/chatUserId';
import { CallRoomErrorBoundary } from '../components/CallRoomErrorBoundary';
import { liveKitAndroidPublishVideoEnabled } from '../config/env';
import {
  LIVEKIT_FALLBACK_ROOM,
  getLiveKitVideoCallRoomOptions,
  liveKitRoomConnectOptions,
} from '../config/livekit';
import { useLiveKitCredentials } from '../hooks/useLiveKitCredentials';
import { useLiveKitConnectionHints } from '../hooks/useLiveKitConnectionHints';
import { useOutgoingCallWithoutConnect } from '../hooks/useOutgoingCallWithoutConnect';
import { useSafeSingleNavigationPop } from '../hooks/useSafeSingleNavigationPop';
import { useGracefulRoomLeave } from '../hooks/useGracefulRoomLeave';
import { useLiveKitSessionEnd } from '../hooks/useLiveKitSessionEnd';
import { useOutgoingCallRingback } from '../hooks/useOutgoingCallRingback';
import { AddPeopleModal } from '../components/AddPeopleModal';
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
  mediaDevices,
  ScreenCapturePickerView,
} from '@livekit/react-native-webrtc';
import { isTorchAvailable, setTorch } from '../services/livekit/torch';
import {
  beginCallTransition,
  beginModeSwitch,
  isCallTransitioning,
} from '../services/callTransitionGuard';
import { callSocket } from '../services/callSocket';
import { leaveGroupCall, notifyGroupCall } from '../services/groupService';
import { Toast } from '../components/Toast';
import { navigationRef } from '../navigation/navigationRef';

import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'VideoCall'>;

/**
 * Android: default off (OEM WebRTC crashes). Opt in with `LIVEKIT_ANDROID_PUBLISH_VIDEO=true` in `.env`.
 * iOS: normal camera publish on connect.
 */
const PUBLISH_VIDEO_ON_LIVEKIT_CONNECT =
  Platform.OS === 'ios' || liveKitAndroidPublishVideoEnabled();
/** Flashlight button in the call controls — hidden for now; flip to bring it back. */
const TORCH_BUTTON_ENABLED = false;
/**
 * Android: mediaProjection service (MainApplication), gated like camera publish.
 * iOS: frames come from the ScreenShare broadcast upload extension (ios/ScreenShare).
 */
const SCREEN_SHARE_SUPPORTED =
  Platform.OS === 'ios' || liveKitAndroidPublishVideoEnabled();
/** Remote video needs subscription; only disable on Android crash-mitigation path. */
const videoCallConnectOptions =
  Platform.OS === 'android' && !liveKitAndroidPublishVideoEnabled()
    ? { ...liveKitRoomConnectOptions, autoSubscribe: false }
    : liveKitRoomConnectOptions;

/** Avoid mounting track/camera hooks until LiveKit is connected (reduces startup crashes). */
function VideoCallGate({
  navigation,
  safePop,
  displayName,
  peerAvatarUrl,
  outcomeOpts,
  forceEndCallWithAlert,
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
  forceEndCallWithAlert: (title: string, body: string) => void;
  routeParams: Props['route']['params'];
  onAddPeople?: () => void;
}) {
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
      callKind: 'video',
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
  useLiveKitAndroidForeground(room, displayName, 'video', routeParams?.liveKitRoom, peerAvatarUrl);

  /** Prevent the screen from sleeping while in a video call. */
  useEffect(() => {
    activateKeepAwake();
    return deactivateKeepAwake;
  }, []);

  /**
   * Register this call so a 2nd incoming call can tear it down cleanly. We register a *silent*
   * disconnect — IncomingCallScreen.accept resets the nav stack itself, so calling
   * navigation.goBack() here would race with that reset.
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
        if (__DEV__) console.warn('[VideoCall] silentDisconnect', e);
      }
    };
    const unregister = registerActiveCall({
      liveKitRoom,
      kind: 'video',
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
   *  In a 1:1 call (countRef.current === 1) the only remote hanging up ends the call.
   *  In a group call (countRef.current > 1) one hangup is just a departure — remaining
   *  participants stay connected. */
  useEffect(() => {
    if (!room) return;
    return subscribeCallHangup(room, () => {
      if (countRef.current <= 1) {
        void leaveRef.current();
      }
    });
  }, [room]);

  /** Peer flipped their side back to audio — mirror by replacing this screen with AudioCall. */
  useEffect(() => {
    if (!room) return;
    return subscribeCallModeChanges(room, msg => {
      if (msg.mode !== 'audio') return;
      try {
        beginModeSwitch();
        beginCallTransition();
        navigation.replace('AudioCall', {
          displayName: routeParams?.displayName ?? displayName,
          liveKitRoom: routeParams?.liveKitRoom,
          avatarUrl: routeParams?.avatarUrl ?? peerAvatarUrl ?? null,
          conversationId: routeParams?.conversationId,
          peerUserId: routeParams?.peerUserId,
          callDirection: routeParams?.callDirection,
        });
      } catch (e) {
        if (__DEV__) console.warn('[VideoCall] mirror mode change', e);
      }
    });
  }, [room, navigation, routeParams, displayName, peerAvatarUrl]);

  const handleSwitchToAudio = useCallback(async () => {
    // A voice call must not keep streaming the screen.
    if (room?.localParticipant?.isScreenShareEnabled) {
      await room.localParticipant.setScreenShareEnabled(false).catch(() => undefined);
    }
    try {
      sendCallModeChange(room, 'audio');
      await new Promise(resolve => setTimeout(resolve, 120));
    } catch (e) {
      if (__DEV__) console.warn('[VideoCall] sendCallModeChange', e);
    }
    try {
      beginModeSwitch();
      beginCallTransition();
      navigation.replace('AudioCall', {
        displayName: routeParams?.displayName ?? displayName,
        liveKitRoom: routeParams?.liveKitRoom,
        avatarUrl: routeParams?.avatarUrl ?? peerAvatarUrl ?? null,
        conversationId: routeParams?.conversationId,
        peerUserId: routeParams?.peerUserId,
        callDirection: routeParams?.callDirection,
      });
    } catch (e) {
      if (__DEV__) console.warn('[VideoCall] navigate AudioCall', e);
    }
  }, [room, navigation, routeParams, displayName, peerAvatarUrl]);

  useEffect(() => {
    if (!room) {
      return;
    }
    const onTrackSubscriptionFailed = (
      trackSid: string,
      participant: RemoteParticipant,
    ) => {
      console.warn('[VideoCall] TrackSubscriptionFailed', {
        trackSid,
        identity: participant?.identity,
      });
    };
    room.on(RoomEvent.TrackSubscriptionFailed, onTrackSubscriptionFailed);
    return () => {
      room.off(RoomEvent.TrackSubscriptionFailed, onTrackSubscriptionFailed);
    };
  }, [room]);

  // LiveKit gave up (connect or reconnect timed out): say so in plain words.
  const [failed, setFailed] = useState(false);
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
        callKind: 'video',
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

  // Track whether callee acknowledged the ring so "Calling…" → "Ringing…" only fires
  // when the callee's device is actually ringing, not just when LiveKit has connected.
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
      kind: 'video',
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
    // 1:1 calls: 3 s grace — if the peer explicitly hung up they sent a data-channel
    // hangup signal already; this only fires for unexpected disconnects.
    // Group calls: 30 s so a participant can rejoin without disrupting others.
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

  // Derive the waiting-room label once here so both the connecting overlay and
  // VideoStage show the same text.
  const waitingLabel = outgoing && !peerIsRinging ? 'Calling…' : 'Ringing… waiting for them to answer';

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
   * Stuck in CONNECTING — the signal handshake never completed. Incoming calls
   * have no answer timer, so without this the screen sits on "Calling…" forever.
   */
  useEffect(() => {
    if (cs !== ConnectionState.Connecting) return;
    const t = setTimeout(() => {
      if (csRef.current !== ConnectionState.Connecting) return;
      setFailed(true);
    }, 30_000);
    return () => clearTimeout(t);
  }, [cs]);

  // If stuck reconnecting for 45 s, give up. (25 s cut in before LiveKit's own
  // retry schedule had finished, ending calls a network handover would have
  // survived.)
  useEffect(() => {
    if (cs !== ConnectionState.Reconnecting) return;
    const t = setTimeout(() => {
      setFailed(true);
    }, 45_000);
    return () => clearTimeout(t);
  }, [cs]);

  const onMinimize = useCallback(() => {
    navigation.dispatch(StackActions.push('BottomTab'));
  }, [navigation]);

  useEffect(() => {
    if (cs === ConnectionState.Connected) setFailed(false);
  }, [cs]);
  const callAgain = useCallback(() => {
    try {
      beginCallTransition();
      navigation.replace('VideoCall', { ...(routeParams ?? {}) });
    } catch (e) {
      if (__DEV__) console.warn('[VideoCall] call again', e);
    }
  }, [navigation, routeParams]);

  const everConnected = !!connectedAtMsRef.current;
  const reconnecting = cs === ConnectionState.Reconnecting;
  const phase = deriveCallPhase({
    connection: cs,
    outgoing,
    peerRinging: peerIsRinging,
    hasRemote: remotes.length > 0,
  });

  if (failed) {
    return (
      <CallFailedView
        name={displayName}
        avatarUrl={peerAvatarUrl}
        onCallAgain={callAgain}
        onClose={() => void leaveCall()}
      />
    );
  }

  if (cs !== ConnectionState.Connected && !(reconnecting && everConnected)) {
    return (
      <SafeAreaView style={styles.overlay} edges={['top']}>
        <CallHeader name={displayName} avatarUrl={peerAvatarUrl} status={reconnecting ? undefined : phaseLabel(phase)}>
          {reconnecting ? <ReconnectingPill /> : null}
        </CallHeader>
        <View style={styles.connectingEnd}>
          <CallControlsBar>
            <CallButton
              icon={c => <PhoneOff size={26} color={c} />}
              label="End"
              tone="end"
              accessibilityLabel="End call"
              onPress={() => {
                // The room may already be torn down (post-remote-hangup): always leave the screen too.
                if (cs === ConnectionState.Disconnected) {
                  safePop();
                } else {
                  void leaveCall();
                }
              }}
            />
          </CallControlsBar>
        </View>
      </SafeAreaView>
    );
  }

  return Platform.OS === 'android' && !liveKitAndroidPublishVideoEnabled() ? (
    <AndroidConnectedCallStage
      navigation={navigation}
      safePop={safePop}
      displayName={displayName}
      peerAvatarUrl={peerAvatarUrl}
      tryEmitOutgoingWithoutConnect={tryEmitOutgoingWithoutConnect}
      onSwitchToAudio={handleSwitchToAudio}
      onMinimize={onMinimize}
      onAddPeople={onAddPeople}
      waitingLabel={waitingLabel}
      reconnecting={reconnecting}
    />
  ) : (
    <VideoStage
      safePop={safePop}
      displayName={displayName}
      peerAvatarUrl={peerAvatarUrl}
      tryEmitOutgoingWithoutConnect={tryEmitOutgoingWithoutConnect}
      forceEndCallWithAlert={forceEndCallWithAlert}
      onSwitchToAudio={handleSwitchToAudio}
      onMinimize={onMinimize}
      onAddPeople={onAddPeople}
      waitingLabel={waitingLabel}
      reconnecting={reconnecting}
    />
  );
}

function AndroidConnectedCallStage({
  safePop,
  displayName,
  peerAvatarUrl,
  tryEmitOutgoingWithoutConnect,
  onSwitchToAudio,
  onMinimize,
  onAddPeople,
  waitingLabel,
  reconnecting,
}: {
  navigation: Props['navigation'];
  safePop: () => void;
  displayName: string;
  peerAvatarUrl?: string | null;
  tryEmitOutgoingWithoutConnect: () => void;
  onSwitchToAudio: () => void;
  onMinimize: () => void;
  onAddPeople?: () => void;
  waitingLabel?: string;
  reconnecting?: boolean;
}) {
  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  // Video calls default to loud-speaker; the hook auto-routes to Bluetooth /
  // wired headphones whenever one is connected.
  const audio = useCallAudio({ preferred: 'speaker' });
  const [audioPickerOpen, setAudioPickerOpen] = useState(false);
  const [autoSwitchBanner, setAutoSwitchBanner] = useState<string | null>(null);
  const { hint, detail } = useLiveKitConnectionHints(room);
  const remotes = useRemoteParticipants();
  const isRinging = remotes.length === 0;
  const timer = useCallTimer(!isRinging && !reconnecting);

  useEffect(() => {
    if (!audio.autoSwitchMessage) return;
    setAutoSwitchBanner(audio.autoSwitchMessage);
    const t = setTimeout(() => {
      setAutoSwitchBanner(null);
      audio.clearAutoSwitchMessage();
    }, 2400);
    return () => clearTimeout(t);
  }, [audio.autoSwitchMessage, audio]);

  useEffect(() => {
    const subscribeAudioOnly = () => {
      remotes.forEach(participant => {
        participant.getTrackPublications().forEach(publication => {
          const remotePublication = publication as RemoteTrackPublication;
          remotePublication.setSubscribed(
            publication.kind === Track.Kind.Audio,
          );
        });
      });
    };

    subscribeAudioOnly();
    room.on(RoomEvent.TrackPublished, subscribeAudioOnly);
    room.on(RoomEvent.TrackSubscribed, subscribeAudioOnly);

    return () => {
      room.off(RoomEvent.TrackPublished, subscribeAudioOnly);
      room.off(RoomEvent.TrackSubscribed, subscribeAudioOnly);
    };
  }, [remotes, room]);

  const leaveCall = useGracefulRoomLeave({
    safePop,
    beforeLeave: tryEmitOutgoingWithoutConnect,
  });

  const onEnd = () => {
    leaveCall();
  };

  const toggleMic = useCallback(() => {
    localParticipant
      .setMicrophoneEnabled(!isMicrophoneEnabled)
      .catch(err => console.warn('[VideoCall] mic toggle', err));
  }, [localParticipant, isMicrophoneEnabled]);

  const openAudioPicker = useCallback(() => setAudioPickerOpen(true), []);
  const closeAudioPicker = useCallback(() => setAudioPickerOpen(false), []);
  const onPickAudioOutput = useCallback(
    async (device: { id: AudioOutputKind }) => {
      await audio.select(device.id);
      if (device.id !== 'route_picker') setAudioPickerOpen(false);
    },
    [audio],
  );

  const activeKind = audio.activeId;
  const activeAudioIcon =
    activeKind === 'bluetooth' ? (
      <Bluetooth size={22} color={'white'} />
    ) : activeKind === 'wired' ? (
      <Headphones size={22} color={'white'} />
    ) : activeKind === 'earpiece' ? (
      <Phone size={22} color={'white'} />
    ) : (
      <Volume2 size={22} color={'white'} />
    );

  const showAndroidVideoNotice = useCallback(() => {
    Dialog.alert(
      'Video unavailable',
      'Android video rendering is temporarily disabled in this build because the native WebRTC video surface is crashing after join. Audio calls stay connected.',
    );
  }, []);

  return (
    <SafeAreaView style={styles.overlay} edges={['top']}>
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
        {peerAvatarUrl ? (
          <FastImage
            source={{ uri: peerAvatarUrl }}
            style={styles.peerAvatarTop}
            resizeMode={FastImage.resizeMode.cover}
          />
        ) : (
          <View style={styles.peerAvatarTopEmpty} />
        )}
        <View style={styles.titleCol}>
          <Text style={styles.topName}>{displayName}</Text>
          {hint !== 'ok' && hint !== 'disconnected' ? (
            <Text style={styles.netHint} numberOfLines={2}>
              {detail || 'Working on connection...'}
            </Text>
          ) : timer ? (
            <Text style={styles.timerText}>{timer}</Text>
          ) : null}
        </View>
        <View style={{ width: 28 }} />
      </View>

      <View style={styles.empty}>
        {peerAvatarUrl ? (
          <FastImage
            source={{ uri: peerAvatarUrl }}
            style={styles.peerAvatarRinging}
            resizeMode={FastImage.resizeMode.cover}
          />
        ) : null}
        <Text style={styles.emptyText}>
          {isRinging
            ? (waitingLabel ?? 'Ringing… waiting for them to answer')
            : 'Connected on audio'}
        </Text>
        <Text style={styles.netHint}>
          Android video is disabled until the native WebRTC crash is resolved.
        </Text>
      </View>

      {autoSwitchBanner ? (
        <View pointerEvents="none" style={styles.autoSwitchBanner}>
          <Text style={styles.autoSwitchBannerText}>{autoSwitchBanner}</Text>
        </View>
      ) : null}

      <View style={styles.controlsRow}>
        <TouchableOpacity
          style={[
            styles.ctrlBtn,
            activeKind === 'earpiece' ? styles.ctrlBtnDim : null,
          ]}
          onPress={openAudioPicker}
          accessibilityRole="button"
          accessibilityLabel="Choose audio output"
        >
          {activeAudioIcon}
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.ctrlBtn,
            !isMicrophoneEnabled ? styles.ctrlBtnDim : null,
          ]}
          onPress={toggleMic}
        >
          {isMicrophoneEnabled ? (
            <Mic size={22} color={'white'} />
          ) : (
            <MicOff size={22} color={'white'} />
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.ctrlBtn}
          onPress={onSwitchToAudio}
          accessibilityRole="button"
          accessibilityLabel="Switch to voice call"
        >
          <Phone size={22} color={'white'} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.ctrlBtn, styles.ctrlBtnDim]}
          onPress={showAndroidVideoNotice}
        >
          <VideoOff size={22} color={'white'} />
        </TouchableOpacity>
      </View>

      <View style={styles.bottomBar}>
        {onAddPeople && (
          <TouchableOpacity
            style={styles.addPeopleBtn}
            onPress={onAddPeople}
            accessibilityRole="button"
            accessibilityLabel="Add people to call"
          >
            <UserPlus size={22} color={'white'} />
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.endBtn} onPress={onEnd}>
          <PhoneOff size={26} color={'white'} />
        </TouchableOpacity>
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

function VideoStage({
  safePop,
  displayName,
  peerAvatarUrl,
  tryEmitOutgoingWithoutConnect,
  forceEndCallWithAlert,
  onSwitchToAudio,
  onMinimize,
  onAddPeople,
  waitingLabel,
  reconnecting,
}: {
  safePop: () => void;
  displayName: string;
  peerAvatarUrl?: string | null;
  tryEmitOutgoingWithoutConnect: () => void;
  forceEndCallWithAlert: (title: string, body: string) => void;
  onSwitchToAudio: () => void;
  onMinimize: () => void;
  onAddPeople?: () => void;
  waitingLabel?: string;
  reconnecting?: boolean;
}) {
  const room = useRoomContext();
  const {
    localParticipant,
    isMicrophoneEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
  } = useLocalParticipant();

  const remoteVisualRefs = useTracks(
    [Track.Source.Camera, Track.Source.ScreenShare],
    { onlySubscribed: false },
  ).filter(item => isTrackReference(item) && !item.participant.isLocal);

  // A live screen share wins over the sharer's camera — otherwise a peer who
  // shares with their camera on would only ever show their face.
  const primaryRemoteVisual =
    remoteVisualRefs.find(
      r =>
        isTrackReference(r) &&
        r.publication?.source === Track.Source.ScreenShare &&
        !!r.publication?.track &&
        !r.publication?.isMuted,
    ) ??
    remoteVisualRefs.find(
      r => isTrackReference(r) && r.publication?.source === Track.Source.Camera,
    ) ??
    remoteVisualRefs.find(
      r =>
        isTrackReference(r) &&
        r.publication?.source === Track.Source.ScreenShare,
    ) ??
    null;

  /** Screens are letterboxed ('contain') so nothing on the shared screen is cropped. */
  const primaryRemoteFit: 'contain' | 'cover' =
    primaryRemoteVisual &&
    isTrackReference(primaryRemoteVisual) &&
    primaryRemoteVisual.publication?.source === Track.Source.ScreenShare
      ? 'contain'
      : 'cover';

  const remoteVisualShowsLive =
    !!primaryRemoteVisual &&
    isTrackReference(primaryRemoteVisual) &&
    !!primaryRemoteVisual.publication?.track &&
    !(
      primaryRemoteVisual.publication.source === Track.Source.Camera &&
      !!primaryRemoteVisual.publication?.isMuted
    );

  const localCameraTrack = useTracks([Track.Source.Camera], {
    onlySubscribed: false,
  }).find(
    item =>
      isTrackReference(item) &&
      item.participant.isLocal &&
      item.publication?.track,
  );

  const audio = useCallAudio({ preferred: 'speaker' });
  const [audioPickerOpen, setAudioPickerOpen] = useState(false);
  const [autoSwitchBanner, setAutoSwitchBanner] = useState<string | null>(null);
  const { hint, detail } = useLiveKitConnectionHints(room);
  const remotes = useRemoteParticipants();
  const isRinging = remotes.length === 0;
  const videoTimer = useCallTimer(!isRinging && !reconnecting);

  const leaveCall = useGracefulRoomLeave({
    safePop,
    beforeLeave: tryEmitOutgoingWithoutConnect,
  });

  // Default video calls to loud-speaker. The hook keeps re-routing whenever a
  // Bluetooth / wired device pairs mid-call.
  useEffect(() => {
    void audio.select('speaker');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      .catch(err => console.warn('[VideoCall] mic toggle', err));
  }, [localParticipant, isMicrophoneEnabled]);

  const toggleCam = useCallback(() => {
    if (Platform.OS === 'android' && !liveKitAndroidPublishVideoEnabled()) {
      forceEndCallWithAlert(
        'Video unavailable',
        'Camera video is off on this Android build unless you enable LIVEKIT_ANDROID_PUBLISH_VIDEO in `.env`.',
      );
      return;
    }
    localParticipant.setCameraEnabled(!isCameraEnabled).catch(err => {
      console.warn('[VideoCall] camera toggle', err);
      forceEndCallWithAlert(
        'Camera failed',
        'Could not start the camera safely. The call will close so the app stays stable.',
      );
    });
  }, [forceEndCallWithAlert, localParticipant, isCameraEnabled]);

  const screenShareBusyRef = useRef(false);
  const screenCapturePickerRef = useRef(null);
  const toggleScreenShare = useCallback(() => {
    // The system capture prompt takes a while; ignore taps until it settles.
    if (screenShareBusyRef.current) return;
    screenShareBusyRef.current = true;
    // iOS: open the system broadcast sheet so the user can start the ScreenShare
    // extension; getDisplayMedia then waits for its frames on the App Group socket.
    const showIosPicker = async () => {
      if (Platform.OS !== 'ios' || isScreenShareEnabled) return;
      const tag = findNodeHandle(screenCapturePickerRef.current);
      if (tag == null) throw new Error('Screen capture picker not mounted');
      await NativeModules.ScreenCapturePickerViewManager.show(tag);
    };
    showIosPicker()
      .then(() => localParticipant.setScreenShareEnabled(!isScreenShareEnabled))
      .catch(err => {
        const msg = String((err as { message?: unknown })?.message ?? err);
        // Cancelling the "Start recording or casting?" prompt is not an error.
        if (/NotAllowedError|Permission denied|cancel/i.test(msg)) return;
        console.warn('[VideoCall] screen share', err);
        Dialog.alert(
          'Screen share',
          'Screen sharing could not start. Please try again.',
        );
      })
      .finally(() => {
        screenShareBusyRef.current = false;
      });
  }, [localParticipant, isScreenShareEnabled]);

  const openAudioPicker = useCallback(() => setAudioPickerOpen(true), []);
  const closeAudioPicker = useCallback(() => setAudioPickerOpen(false), []);
  const onPickAudioOutput = useCallback(
    async (device: { id: AudioOutputKind }) => {
      await audio.select(device.id);
      if (device.id !== 'route_picker') setAudioPickerOpen(false);
    },
    [audio],
  );
  const videoActiveKind = audio.activeId;
  const videoActiveAudioIcon = (c: string) =>
    videoActiveKind === 'bluetooth' ? (
      <Bluetooth size={26} color={c} />
    ) : videoActiveKind === 'wired' ? (
      <Headphones size={26} color={c} />
    ) : videoActiveKind === 'earpiece' ? (
      <Phone size={26} color={c} />
    ) : (
      <Volume2 size={26} color={c} />
    );

  const [mainIsLocal, setMainIsLocal] = useState(false);
  const [facingUser, setFacingUser] = useState(true);

  /**
   * Torch: only for the back camera on devices with a flash. Any new capture
   * session (camera flip, camera off/on, a restarted track) starts with the
   * flash off natively, so the state just follows those changes.
   */
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const torchBusyRef = useRef(false);
  const localCameraTrackId =
    localCameraTrack && isTrackReference(localCameraTrack)
      ? localCameraTrack.publication?.track?.mediaStreamTrack?.id ?? null
      : null;
  const showTorch =
    TORCH_BUTTON_ENABLED &&
    PUBLISH_VIDEO_ON_LIVEKIT_CONNECT &&
    torchSupported &&
    isCameraEnabled &&
    !facingUser &&
    !!localCameraTrackId;

  useEffect(() => {
    let alive = true;
    isTorchAvailable().then(ok => {
      if (alive) setTorchSupported(ok);
    });
    return () => {
      alive = false;
      // Call end: the camera track is disposed (which drops the flash), but turn it
      // off explicitly too — iOS can leave the torch lit on the device otherwise.
      setTorch(false, null).catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    setTorchOn(false);
  }, [facingUser, isCameraEnabled, localCameraTrackId]);

  const toggleTorch = useCallback(async () => {
    if (torchBusyRef.current) return;
    torchBusyRef.current = true;
    const next = !torchOn;
    try {
      await setTorch(next, localCameraTrackId);
      setTorchOn(next);
    } catch (e) {
      console.warn('[VideoCall] torch toggle', e);
      setTorchOn(false);
    } finally {
      torchBusyRef.current = false;
    }
  }, [torchOn, localCameraTrackId]);

  const hasLocalVideo =
    !!localCameraTrack &&
    isTrackReference(localCameraTrack) &&
    !!localCameraTrack.publication?.track;

  const showPip =
    (mainIsLocal && (!!primaryRemoteVisual || remotes.length > 0)) ||
    (!mainIsLocal && hasLocalVideo);

  /** Below top bar row; SafeAreaView `edges` already offsets from the status bar. */
  const pipTop = 56;

  const isGroupMode = remotes.length > 1;
  const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
  const gridRows = Math.ceil((remotes.length + 1) / 2);
  const tileWidth = (SCREEN_W - 3) / 2;
  const tileHeight = Math.max(80, (SCREEN_H - 230 - (gridRows + 1)) / gridRows);

  const keyForTrack = useCallback(
    (item: NonNullable<typeof primaryRemoteVisual>, idx: number) =>
      isTrackReference(item)
        ? `${item.participant.identity}_${
            item.publication?.trackSid ?? 'pub'
          }_${item.publication?.source ?? 'src'}_${idx}`
        : `t_${idx}`,
    [],
  );

  /**
   * Switch front ↔ back camera.
   *
   * The old version flipped `facingUser` up front and, on failure, "reverted"
   * with the same stale `!facingUser` — i.e. set it to the new value again. The
   * preview's mirroring follows `facingUser`, so any failed or partial switch
   * left the self-view mirrored on the back camera (reversed text) or unmirrored
   * on the front one.
   *
   * `restartTrack({ facingMode })` is the primary path: it swaps the capture in
   * place on the SAME published track (no renegotiation, the peer never loses
   * video) and stores the facing in the track's constraints, so turning the
   * camera off and on again keeps the side you picked. Device-id switching is
   * the fallback for devices that ignore facingMode.
   */
  const flipBusyRef = useRef(false);
  const flipCamera = async () => {
    if (flipBusyRef.current) return;
    flipBusyRef.current = true;
    const nextFront = !facingUser;
    try {
      const pub = room.localParticipant.getTrackPublication(Track.Source.Camera);
      const track = pub?.track;
      let switched = false;
      if (track instanceof LocalVideoTrack) {
        try {
          await track.restartTrack({ facingMode: nextFront ? 'user' : 'environment' });
          switched = true;
        } catch (e) {
          if (__DEV__) console.warn('[VideoCall] restartTrack facingMode', e);
        }
      }
      if (!switched) {
        const devices = (await mediaDevices.enumerateDevices()) as Array<{
          kind?: string;
          facing?: string;
          deviceId?: string;
        }>;
        const want = nextFront ? 'front' : 'environment';
        const device = devices.find(d => d.kind === 'videoinput' && d.facing === want);
        if (device?.deviceId) {
          switched = await room.switchActiveDevice('videoinput', device.deviceId);
        }
      }
      // Only now does the preview's mirroring change — it always matches the
      // camera actually capturing.
      if (switched) setFacingUser(nextFront);
      else console.warn('[VideoCall] camera switch failed');
    } catch (error) {
      console.warn('[VideoCall] Failed to switch camera:', error);
    } finally {
      flipBusyRef.current = false;
    }
  };
  const renderPeerPausedMain = () => (
    <View style={styles.waitingMain}>
      {peerAvatarUrl ? (
        <FastImage
          source={{ uri: peerAvatarUrl }}
          style={styles.peerAvatarVideoPaused}
          resizeMode={FastImage.resizeMode.cover}
        />
      ) : (
        <View style={styles.peerAvatarVideoPausedEmpty} />
      )}
      <Text style={styles.emptyText}>Video paused</Text>
    </View>
  );

  const renderMainLayer = () => {
    if (mainIsLocal) {
      if (
        hasLocalVideo &&
        localCameraTrack &&
        isTrackReference(localCameraTrack)
      ) {
        return (
          <VideoTrack
            key={localCameraTrack.publication?.trackSid ?? 'local-main'}
            trackRef={localCameraTrack}
            style={styles.mainVideoFill}
            // Self-view is mirrored like a mirror only for the FRONT camera; the
            // back camera must show the world as it is. The peer always gets the
            // unmirrored stream, so their view is correct either way.
            mirror={facingUser}
            zOrder={0}
          />
        );
      }
      return (
        <View style={styles.waitingMain}>
          <Text style={styles.emptyText}>Your camera is off</Text>
        </View>
      );
    }

    if (primaryRemoteVisual && remoteVisualShowsLive) {
      return (
        <VideoTrack
          key={keyForTrack(primaryRemoteVisual, 0)}
          trackRef={primaryRemoteVisual}
          style={styles.mainVideoFill}
          objectFit={primaryRemoteFit}
          zOrder={0}
        />
      );
    }

    if (!isRinging && remotes.length > 0) {
      return renderPeerPausedMain();
    }

    return (
      <View style={styles.waitingMain}>
        {peerAvatarUrl && isRinging ? (
          <FastImage
            source={{ uri: peerAvatarUrl }}
            style={styles.peerAvatarRinging}
            resizeMode={FastImage.resizeMode.cover}
          />
        ) : null}
        <Text style={styles.emptyText}>
          {isRinging
            ? (waitingLabel ?? 'Ringing… waiting for them to answer')
            : 'Waiting for video…'}
        </Text>
      </View>
    );
  };

  const renderPipLayer = () => {
    if (mainIsLocal && primaryRemoteVisual && remoteVisualShowsLive) {
      return (
        <VideoTrack
          key={keyForTrack(primaryRemoteVisual, 0)}
          trackRef={primaryRemoteVisual}
          style={styles.pipVideo}
          objectFit={primaryRemoteFit}
          zOrder={1}
        />
      );
    }
    if (mainIsLocal && !isRinging && remotes.length > 0) {
      return peerAvatarUrl ? (
        <FastImage
          source={{ uri: peerAvatarUrl }}
          style={styles.pipVideo}
          resizeMode={FastImage.resizeMode.cover}
        />
      ) : (
        <View style={[styles.pipVideo, styles.pipAvatarPlaceholder]} />
      );
    }
    if (
      !mainIsLocal &&
      hasLocalVideo &&
      localCameraTrack &&
      isTrackReference(localCameraTrack)
    ) {
      return (
        <VideoTrack
          key={localCameraTrack.publication?.trackSid ?? 'local-pip'}
          trackRef={localCameraTrack}
          style={styles.pipVideo}
          mirror={facingUser}
          zOrder={1}
        />
      );
    }
    return null;
  };

  return (
    <SafeAreaView style={styles.videoStageRoot} edges={['top', 'bottom']}>
      <View style={styles.videoStageInner}>
        {isGroupMode ? (
          <ScrollView
            style={StyleSheet.absoluteFill}
            contentContainerStyle={[styles.groupGrid, { minHeight: SCREEN_H - 180 }]}
          >
            {remotes.map(participant => {
              const camRef = remoteVisualRefs.find(
                r =>
                  isTrackReference(r) &&
                  r.participant.identity === participant.identity &&
                  r.publication?.source === Track.Source.Camera,
              );
              const shareRef = remoteVisualRefs.find(
                r =>
                  isTrackReference(r) &&
                  r.participant.identity === participant.identity &&
                  r.publication?.source === Track.Source.ScreenShare &&
                  !!r.publication?.track &&
                  !r.publication?.isMuted,
              );
              const hasCam =
                !!camRef &&
                isTrackReference(camRef) &&
                !!camRef.publication?.track &&
                !camRef.publication?.isMuted;
              return (
                <View
                  key={participant.identity}
                  style={[styles.gridTile, { width: tileWidth, height: tileHeight }]}
                >
                  {shareRef && isTrackReference(shareRef) ? (
                    <VideoTrack
                      trackRef={shareRef}
                      style={StyleSheet.absoluteFill}
                      objectFit="contain"
                      zOrder={0}
                    />
                  ) : hasCam && camRef ? (
                    <VideoTrack trackRef={camRef} style={StyleSheet.absoluteFill} zOrder={0} />
                  ) : (
                    <View style={styles.gridTilePlaceholder}>
                      <View style={styles.gridInitialCircle}>
                        <Text style={styles.gridInitialText}>
                          {(participant.name ?? participant.identity ?? '?').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    </View>
                  )}
                  <View style={styles.gridTileLabel} pointerEvents="none">
                    <Text style={styles.gridTileLabelText} numberOfLines={1}>
                      {participant.name ?? participant.identity ?? 'Guest'}
                    </Text>
                  </View>
                </View>
              );
            })}
            <View style={[styles.gridTile, { width: tileWidth, height: tileHeight }]}>
              {hasLocalVideo && localCameraTrack && isTrackReference(localCameraTrack) ? (
                <VideoTrack
                  trackRef={localCameraTrack}
                  style={StyleSheet.absoluteFill}
                  mirror={facingUser}
                  zOrder={0}
                />
              ) : (
                <View style={styles.gridTilePlaceholder}>
                  <View style={styles.gridInitialCircle}>
                    <Text style={styles.gridInitialText}>Y</Text>
                  </View>
                </View>
              )}
              <View style={styles.gridTileLabel} pointerEvents="none">
                <Text style={styles.gridTileLabelText} numberOfLines={1}>You</Text>
              </View>
            </View>
          </ScrollView>
        ) : (
          <View style={styles.mainVideoLayer} collapsable={false}>
            {renderMainLayer()}
          </View>
        )}

        <View style={styles.topBarAbs}>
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
          {peerAvatarUrl ? (
            <FastImage
              source={{ uri: peerAvatarUrl }}
              style={styles.peerAvatarTop}
              resizeMode={FastImage.resizeMode.cover}
            />
          ) : (
            <View style={styles.peerAvatarTopEmpty} />
          )}
          <View style={styles.titleCol}>
            <Text style={styles.topName}>{displayName}</Text>
            {reconnecting ? (
              <>
                {videoTimer ? (
                  <Text style={styles.timerText}>{timerLine('reconnecting', videoTimer)}</Text>
                ) : null}
                <ReconnectingPill />
              </>
            ) : hint !== 'ok' && hint !== 'disconnected' ? (
              <Text style={styles.netHint} numberOfLines={2}>
                {detail || 'Working on connection…'}
              </Text>
            ) : videoTimer ? (
              <Text style={styles.timerText}>{videoTimer}</Text>
            ) : null}
          </View>
          {/* + Add people button (top right, WhatsApp style) */}
          {onAddPeople ? (
            <TouchableOpacity
              onPress={onAddPeople}
              style={styles.addPeopleTopBtn}
              accessibilityRole="button"
              accessibilityLabel="Add people to call"
            >
              <UserPlus size={22} color={'white'} />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 28 }} />
          )}
        </View>

        {!isGroupMode && showPip ? (
          <Pressable
            style={[styles.pipWrap, { top: pipTop }]}
            onPress={() => setMainIsLocal(v => !v)}
            accessibilityRole="button"
            accessibilityLabel="Swap main and picture-in-picture video"
            collapsable={false}
          >
            {renderPipLayer()}
          </Pressable>
        ) : null}

        <View style={styles.bottomStackAbs}>
          {autoSwitchBanner ? (
            <View pointerEvents="none" style={styles.autoSwitchBanner}>
              <Text style={styles.autoSwitchBannerText}>
                {autoSwitchBanner}
              </Text>
            </View>
          ) : isScreenShareEnabled ? (
            <View pointerEvents="none" style={styles.autoSwitchBanner}>
              <Text style={styles.autoSwitchBannerText}>
                You're sharing your screen
              </Text>
            </View>
          ) : null}
          <View style={styles.controlsRow}>
            <CallButton
              icon={videoActiveAudioIcon}
              label="Audio"
              active={videoActiveKind !== 'earpiece'}
              onPress={openAudioPicker}
              accessibilityLabel="Choose audio output"
            />
            <CallButton
              icon={c =>
                isMicrophoneEnabled ? (
                  <Mic size={26} color={c} />
                ) : (
                  <MicOff size={26} color={c} />
                )
              }
              label="Mute"
              active={!isMicrophoneEnabled}
              onPress={toggleMic}
              accessibilityLabel="Mute microphone"
            />
            <CallButton
              icon={c =>
                isCameraEnabled ? (
                  <Video size={26} color={c} />
                ) : (
                  <VideoOff size={26} color={c} />
                )
              }
              label="Camera"
              active={!isCameraEnabled}
              onPress={toggleCam}
              accessibilityLabel="Camera"
            />
            <CallButton
              icon={c => <Phone size={26} color={c} />}
              label="Voice"
              onPress={onSwitchToAudio}
              accessibilityLabel="Switch to voice call"
            />
            {isCameraEnabled &&
            (Platform.OS === 'ios' ||
              (Platform.OS === 'android' &&
                liveKitAndroidPublishVideoEnabled())) ? (
              <CallButton
                icon={c => <SwitchCamera size={26} color={c} />}
                label="Flip"
                onPress={() => {
                  flipCamera().catch(() => undefined);
                }}
                accessibilityLabel="Switch camera"
              />
            ) : null}
            {showTorch ? (
              <CallButton
                icon={c =>
                  torchOn ? (
                    <Flashlight size={26} color={c} />
                  ) : (
                    <FlashlightOff size={26} color={c} />
                  )
                }
                label="Torch"
                active={torchOn}
                onPress={() => {
                  toggleTorch().catch(() => undefined);
                }}
                accessibilityLabel={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
              />
            ) : null}
            {SCREEN_SHARE_SUPPORTED ? (
              <CallButton
                icon={c => <MonitorUp size={26} color={c} />}
                label="Share"
                active={isScreenShareEnabled}
                onPress={toggleScreenShare}
                accessibilityLabel={isScreenShareEnabled ? 'Stop sharing screen' : 'Share screen'}
              />
            ) : null}
            {Platform.OS === 'ios' && SCREEN_SHARE_SUPPORTED ? (
              <View style={styles.hiddenPicker} pointerEvents="none">
                <ScreenCapturePickerView ref={screenCapturePickerRef} />
              </View>
            ) : null}
          </View>

          <View style={styles.bottomBar}>
            <CallButton
              icon={c => <PhoneOff size={26} color={c} />}
              label="End"
              tone="end"
              onPress={onEnd}
            />
          </View>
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

const VideoCallScreen: React.FC<Props> = ({ navigation, route }) => {
  // AddPeopleModal state lives outside LiveKitRoom so render errors in the modal
  // cannot propagate into the LiveKit error boundary and kill the video call.
  const [addPeopleVisible, setAddPeopleVisible] = useState(false);
  // OS blocked the camera or microphone: explain and offer Settings instead of an alert.
  const [permBlocked, setPermBlocked] = useState(false);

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
      callLabel: 'Video call',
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
        console.error('[VideoCall] AudioSession', e);
        Dialog.alert(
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

  useEffect(() => {
    if (__DEV__ && Platform.OS === 'android') {
      console.log(
        '[VideoCall] Android join: LiveKitRoom video=',
        PUBLISH_VIDEO_ON_LIVEKIT_CONNECT,
        liveKitAndroidPublishVideoEnabled()
          ? '(LIVEKIT_ANDROID_PUBLISH_VIDEO enabled — watch for OEM WebRTC crashes)'
          : '(camera publish off unless LIVEKIT_ANDROID_PUBLISH_VIDEO=true in .env)',
      );
    }
  }, []);

  return (
    <>
    <View style={styles.container}>
      {loading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator color={'white'} size="large" />
          <Text style={styles.statusText}>Connecting to Hopechat…</Text>
          {/* Cancellable from the first frame — see AudioCallScreen. */}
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
          key={route.params?.liveKitRoom ?? 'video-call'}
          serverUrl={serverUrl}
          token={token}
          connect={true}
          audio={true}
          video={PUBLISH_VIDEO_ON_LIVEKIT_CONNECT}
          screen={false}
          options={getLiveKitVideoCallRoomOptions()}
          connectOptions={videoCallConnectOptions}
          onDisconnected={onDisconnected}
          onError={onError}
          onEncryptionError={onEncryptionError}
          onMediaDeviceFailure={failure => {
            console.warn('[VideoCall] media device', failure);
            if (isPermissionFailure(failure)) {
              setPermBlocked(true);
              return;
            }
            forceEndCallWithAlert(
              'Camera or microphone',
              typeof failure === 'string'
                ? failure
                : 'Could not access camera or mic — check permissions and try again.',
            );
          }}
        >
          <CallRoomErrorBoundary title="Video call error" onClose={safePop}>
            <VideoCallGate
              navigation={navigation}
              safePop={safePop}
              displayName={calleeName}
              peerAvatarUrl={route.params?.avatarUrl}
              forceEndCallWithAlert={forceEndCallWithAlert}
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
          <Text style={styles.missingTitle}>Cannot start video call</Text>
          <Text style={styles.missingBody}>
            {error ??
              'No LiveKit token or signaling URL — check LIVEKIT_* entries in `.env` and restart Metro.'}
          </Text>
          <Text style={styles.missingTiny}>
            Room hint: {route.params?.liveKitRoom ?? '-'} - Reload after editing
            `.env` clears Metro cache.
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
      {route.params?.shopCall?.products?.length ? (
        <ShopCallShowing customerName={route.params.shopCall.customerName} products={route.params.shopCall.products} />
      ) : null}
    </View>

    {permBlocked ? (
      <CallPermissionView
        peerName={calleeName}
        kind="video"
        avatarUrl={route.params?.avatarUrl}
        onNotNow={safePop}
      />
    ) : null}

    {/* AddPeopleModal rendered outside LiveKitRoom to avoid error-boundary interference */}
    <AddPeopleModal
      visible={addPeopleVisible}
      onClose={() => setAddPeopleVisible(false)}
      liveKitRoom={route.params?.liveKitRoom ?? ''}
      callKind="video"
      isGroupCall={route.params?.isGroupCall}
      groupId={route.params?.isGroupCall ? route.params?.conversationId : undefined}
    />
    </>
  );
};

export default VideoCallScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  videoStageRoot: {
    flex: 1,
    backgroundColor: '#000',
  },
  videoStageInner: {
    flex: 1,
    position: 'relative',
  },
  mainVideoLayer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#000',
  },
  mainVideoFill: {
    width: '100%',
    height: '100%',
    backgroundColor: '#111',
  },
  waitingMain: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    backgroundColor: '#0a0a0a',
    gap: 12,
  },
  topBarAbs: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    zIndex: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
    backgroundColor: 'rgba(0,0,0,0.3)',
    paddingTop: 12,
  },
  bottomStackAbs: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 25,
    paddingBottom: 10,
    backgroundColor: 'transparent',
  },
  autoSwitchBanner: {
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginBottom: 8,
  },
  autoSwitchBannerText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  pipWrap: {
    position: 'absolute',
    right: 12,
    width: 108,
    height: 160,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000',
    zIndex: 20,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  pipVideo: {
    width: '100%',
    height: '100%',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  peerAvatarTop: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  peerAvatarTopEmpty: {
    width: 38,
    height: 38,
  },
  peerAvatarRinging: {
    width: 120,
    height: 120,
    borderRadius: 60,
    marginBottom: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  peerAvatarVideoPaused: {
    width: 168,
    height: 168,
    borderRadius: 84,
    marginBottom: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  peerAvatarVideoPausedEmpty: {
    width: 168,
    height: 168,
    borderRadius: 84,
    marginBottom: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  pipAvatarPlaceholder: {
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  titleCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  topName: {
    color: 'white',
    fontSize: 19,
    fontWeight: '700',
  },
  netHint: {
    color: 'rgba(255,230,160,0.95)',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  timerText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  controlsRow: {
    flexDirection: 'row',
    // Too many buttons for a narrow phone wrap onto a second, centered row
    // instead of running off both edges.
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 12,
    rowGap: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  ctrlBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlBtnDim: {
    backgroundColor: 'rgba(255,255,255,0.32)',
  },
  ctrlHighlight: {
    backgroundColor: 'rgba(59,130,246,0.75)',
  },
  // iOS broadcast picker: only its button is tapped programmatically.
  hiddenPicker: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  addPeopleTopBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomBar: {
    paddingVertical: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  addPeopleBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  endBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: CALL_RED,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    padding: 1,
    gap: 1,
    backgroundColor: '#000',
  },
  gridTile: {
    backgroundColor: '#1a1a1a',
    overflow: 'hidden',
    borderRadius: 8,
  },
  gridTilePlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1c2033',
  },
  gridInitialCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridInitialText: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '700',
  },
  gridTileLabel: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  gridTileLabelText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  empty: {
    paddingTop: 40,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 15,
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
    backgroundColor: '#0a0a0a',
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
    backgroundColor: '#0a0a0a',
  },
  missingTitle: {
    color: 'white',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 10,
  },
  missingBody: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 15,
    lineHeight: 22,
  },
  missingTiny: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    marginTop: 16,
  },
  backGhost: {
    marginTop: 28,
    alignSelf: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  backGhostText: {
    color: 'white',
    fontWeight: '700',
  },
  connectingEnd: { flex: 1, justifyContent: 'flex-end' },
});

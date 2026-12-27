import React, { useEffect } from 'react';
import { AppState, DeviceEventEmitter, Platform, Settings } from 'react-native';
import RNCallKeep from 'react-native-callkeep';
import RNVoipPushNotification from 'react-native-voip-push-notification';
import { RELOAD_CHAT_LIST_EVENT } from '../context/ChatsContext';
import NetInfo from '@react-native-community/netinfo';
import { getApp } from '@react-native-firebase/app';
import {
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  registerDeviceForRemoteMessages,
  requestPermission,
} from '@react-native-firebase/messaging';
import notifee, { AuthorizationStatus, EventType } from '@notifee/react-native';

import { useAppSelector } from '../hooks/redux';
import { selectHopeChatLoggedIn, setActivePage } from '../redux/features/auth/authSlice';
import { store } from '../redux/store';
import {
  BACKGROUND_CALL_CANCELLED_EVENT,
  CALL_CANCELLED_MESSAGE_TYPE,
  readCallHandled,
  INCOMING_CALL_MESSAGE_TYPE,
  callPayloadSentAtMs,
  isDeclineOutdated,
  normalizeFcmData,
  parseIncomingCallPayload,
} from '../services/incomingCall/payload';
import {
  consumePendingIncomingCall,
  navigateIncomingCall,
  clearPendingIncomingCall,
  markCallCancelled,
  markCallAnswered,
  isCallCancelled,
  isCallAnswered,
  isStaleCallEnd,
  noteCallEnd,
  noteCallInvite,
  markCallHandledElsewhere,
  wasCallHandledElsewhere,
} from '../services/incomingCall/navigateIncomingCall';
import {
  cancelAndroidIncomingCallNotification,
  readRingingAndroidCall,
} from '../services/incomingCall/androidIncomingCallUi';
import {
  stopIncomingCallRingtone,
  consumePendingAutoAcceptData,
  consumePendingRejectData,
} from '../services/incomingCall/callRingtone';
import {
  isVoipRinging,
  noteCallKitAnswer,
  noteCallKitEnd,
  noteVoipPush,
  takeCallsForRoom,
  takeRingingForRoom,
} from '../services/incomingCall/voipCalls';
import { ensureCallReliability } from '../services/incomingCall/callReliability';
import { navigationRef } from '../navigation/navigationRef';
import {
  emitCallWaiting,
  emitCallWaitingCleared,
} from '../services/incomingCall/callWaitingBus';
import { postFcmTokenToHopenity } from '../services/registerFcmDeviceToken';
import { postVoipTokenToHopenity, readLastKnownVoipToken, rememberVoipToken } from '../services/registerVoipDeviceToken';
import { publishKeys } from '../services/e2ee/keyDirectory';
import { syncSenderKeys } from '../services/e2ee/groupSenderKeys';
import { userIdFromBlob } from '../services/hopenitySharedAuth';
import { startHistory, syncNow } from '../services/e2ee/archive';
import { sendWaitingTimers } from '../services/userSettingsService';
import {
  getActiveCall,
  endActiveCallForReplacement,
  endActiveCallForRemoteHangup,
  onActiveCallGone,
  readPersistedActiveCall,
} from '../services/livekit/activeCallRegistry';
import {
  HANGUP_ACTION_ID,
  ONGOING_NOTIFICATION_ID,
  stopLiveKitCallForeground,
} from '../services/livekit/liveKitCallForeground';
import {
  consumePendingOpenActiveCall,
  consumePendingOpenActiveCallData,
  OPEN_ACTIVE_CALL_EVENT,
  type PendingCallScreenData,
} from '../services/livekit/pendingCallScreenOpen';
import { StackActions, CommonActions } from '@react-navigation/native';
import { emitCallOutcome } from '../services/callOutcomeBus';
import {
  CALL_TAKEN_HERE_EVENT,
  callEndSignalledSince,
  notifyCallEndedByRoom,
  notifyCallHandledHere,
  notifyCallRinging,
  readRingStatus,
} from '../services/invitePeerToHopeChatCall';
import { confirmPushDelivered } from '../services/deliveryAck';
import { callSocket } from '../services/callSocket';
import {
  displayMessagingNotification,
  notificationChatId,
  notificationTargetPage,
} from '../services/notifications/messageNotification';
import CallReliabilityPrompt from './CallReliabilityPrompt';

/**
 * If the IncomingCallScreen is currently showing for this room, dismiss it.
 * Called when a call_cancelled FCM arrives while the app is foregrounded.
 */
function dismissIncomingCallIfShowing(liveKitRoom?: string): void {
  if (!navigationRef.isReady()) return;
  const current = navigationRef.getCurrentRoute();
  if (current?.name !== 'IncomingCall') return;
  const params = current.params as { liveKitRoom?: string } | undefined;
  if (liveKitRoom && params?.liveKitRoom !== liveKitRoom) return;
  stopIncomingCallRingtone();
  void cancelAndroidIncomingCallNotification();
  navigationRef.goBack();
}

/**
 * The peer hung up / declined. This has to END the call screen, not just drop the
 * LiveKit connection — `leave()` is the silent variant used for call replacement,
 * and calling it here is what left the caller's phone showing "Calling…" forever
 * after the other side declined.
 */
/**
 * Every notification surface a call can own, cleared in one place.
 *
 * The cancel paths used to clear only the *incoming* notification and the
 * ringtone, leaving the ongoing-call notification (and its foreground service)
 * alive after the other side hung up — the tray kept showing a call that no
 * longer existed, and its Hang up button acted on a dead room.
 */
function clearAllCallNotifications(): void {
  stopIncomingCallRingtone();
  void cancelAndroidIncomingCallNotification();
  void stopLiveKitCallForeground().catch(() => undefined);
}

function endActiveCallIfMatchesRoom(liveKitRoom?: string): void {
  if (!liveKitRoom) return;
  const active = getActiveCall();
  if (!active || active.liveKitRoom !== liveKitRoom) return;
  void endActiveCallForRemoteHangup(liveKitRoom);
}

/**
 * End the native CallKit ring for a cancelled call. Nothing ever did: a call
 * reported to CallKit from a VoIP push kept ringing on the iPhone after the
 * caller hung up, because only the app's own ringtone/notification were torn
 * down.
 */
const CALLKIT_ENDED = { remote: 2, answered: 4, declined: 5 } as const; // CXCallEndedReason
function endCallKitCallsForRoom(
  liveKitRoom?: string,
  why: keyof typeof CALLKIT_ENDED = 'remote',
  endedAt?: number,
): void {
  if (Platform.OS !== 'ios' || !liveKitRoom) return;
  for (const uuid of takeRingingForRoom(liveKitRoom, endedAt)) endCallKitCall(uuid, why);
}

function endCallKitCall(uuid: string, why: keyof typeof CALLKIT_ENDED): void {
  try {
    RNCallKeep.reportEndCallWithUUID(uuid, CALLKIT_ENDED[why]);
  } catch { /* CallKit may already have ended it */ }
}

const STATUS_CHECK_MS = 2_000;

/**
 * A closed iPhone is woken by the push alone. "The caller hung up" or "answered on your other phone"
 * may have gone out before this app was connected, and Apple forbids a second push for it, so the
 * phone asks the server for as long as it rings.
 */
async function watchVoipRing(uuid: string, data: Record<string, string>): Promise<void> {
  const liveKitRoom = data.liveKitRoom || data.room || '';
  const sentAtMs = callPayloadSentAtMs(data);
  const until = Date.now() + 60_000;
  while (isVoipRinging(uuid) && Date.now() < until) {
    const status = await readRingStatus({ token: store.getState().auth.token, liveKitRoom, sentAtMs });
    if (!isVoipRinging(uuid)) return;
    if (status && status !== 'ringing') {
      handleCallCancelled({
        type: CALL_CANCELLED_MESSAGE_TYPE,
        liveKitRoom,
        ts: String(sentAtMs ?? Date.now()),
        ...(status === 'over' ? {} : { handledElsewhere: status }),
      });
      return;
    }
    await new Promise(resolve => setTimeout(resolve, STATUS_CHECK_MS));
  }
}

/** Answered on the lock screen of a closed app: the call has to wait until its screens exist. */
async function whenNavigationReady(): Promise<boolean> {
  for (let i = 0; i < 200 && !navigationRef.isReady(); i += 1) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return navigationRef.isReady();
}

/**
 * `call_cancelled`, from the socket or a push: the other side ended the call, or this person took it
 * on another of their devices.
 */
function handleCallCancelled(data: Record<string, string>): void {
  const room = data.liveKitRoom || data.room;
  const handled = readCallHandled(data);
  if (handled?.byThisDevice) return;
  const endedAt = callPayloadSentAtMs(data);
  if (isStaleCallEnd(room, endedAt)) {
    // About an earlier call. Only a ring of that call may still be open.
    endCallKitCallsForRoom(room, handled?.outcome, endedAt);
    return;
  }
  noteCallEnd(room, endedAt);
  // Withdraw a call-waiting offer if that caller gave up before we answered.
  if (room) emitCallWaitingCleared(room);
  if (handled) {
    // Only the ring stops. A live call on this phone is never touched.
    if (room) markCallHandledElsewhere(room, callPayloadSentAtMs(data));
    stopIncomingCallRingtone();
    void cancelAndroidIncomingCallNotification();
  } else {
    if (room) markCallCancelled(room, callPayloadSentAtMs(data));
    // Stop every ringing/ongoing surface immediately before anything else.
    clearAllCallNotifications();
  }
  endCallKitCallsForRoom(room, handled?.outcome);
  dismissIncomingCallIfShowing(room);
  if (!handled) endActiveCallIfMatchesRoom(room);
  // Kill any buffered navigation that hasn't fired yet — prevents the
  // IncomingCallScreen from opening after nav becomes ready.
  clearPendingIncomingCall(room);
}

/**
 * Accept a call directly — skips IncomingCallScreen entirely so the user lands
 * straight on the call screen with no intermediate flash.
 */
async function acceptCallDirectly(parsed: ReturnType<typeof parseIncomingCallPayload>): Promise<void> {
  if (__DEV__) {
    console.log('[HopeChat DEBUG][fg] acceptCallDirectly', {
      parsed,
      navReady: navigationRef.isReady(),
    });
  }
  if (!parsed) return;
  noteCallInvite(parsed.liveKitRoom, parsed.sentAtMs);
  stopIncomingCallRingtone();
  void cancelAndroidIncomingCallNotification();
  // Later copies of this invite (socket/FCM/VoIP) must not ring mid-call.
  if (parsed.liveKitRoom) markCallAnswered(parsed.liveKitRoom, parsed.sentAtMs);
  void notifyCallHandledHere({
    token: store.getState().auth.token,
    liveKitRoom: parsed.liveKitRoom,
    outcome: 'answered',
  });
  if (!(await whenNavigationReady())) return;
  // The caller may have hung up while the app was starting.
  if (isCallCancelled(parsed.liveKitRoom, parsed.sentAtMs)) return;

  const isGroupRing = Boolean(parsed.isGroupCall && parsed.groupName);
  const params = {
    // Group call screens are titled by the group, not the caller.
    displayName: isGroupRing ? (parsed.groupName as string) : parsed.displayName ?? '',
    liveKitRoom: parsed.liveKitRoom,
    avatarUrl: (isGroupRing ? parsed.groupPhotoUrl ?? parsed.avatarUrl : parsed.avatarUrl) ?? null,
    conversationId: parsed.conversationId,
    peerUserId: parsed.callerId,
    callDirection: 'incoming' as const,
    isGroupCall: isGroupRing || undefined,
  };
  const targetRoute = parsed.callKind === 'video' ? 'VideoCall' : 'AudioCall';

  const active = getActiveCall();
  if (active && active.liveKitRoom !== parsed.liveKitRoom) {
    if (__DEV__) console.log('[HopeChat DEBUG][fg] acceptCallDirectly — replacing existing active call', active.liveKitRoom);
    await endActiveCallForReplacement(parsed.liveKitRoom);
    // Give native WebRTC teardown a moment to settle before joining the new room.
    await new Promise(resolve => setTimeout(resolve, 150));
    navigationRef.dispatch(
      CommonActions.reset({ index: 1, routes: [{ name: 'BottomTab' }, { name: targetRoute, params }] }),
    );
  } else {
    if (__DEV__) console.log('[HopeChat DEBUG][fg] acceptCallDirectly — pushing', targetRoute, params);
    // In place of this call's own ring screen: left underneath, its one-minute timer would close the call.
    const current = navigationRef.getCurrentRoute();
    const ringRoom = (current?.params as { liveKitRoom?: string } | undefined)?.liveKitRoom;
    navigationRef.dispatch(
      current?.name === 'IncomingCall' && ringRoom === parsed.liveKitRoom
        ? StackActions.replace(targetRoute, params)
        : StackActions.push(targetRoute, params),
    );
  }
  if (__DEV__) {
    console.log('[HopeChat DEBUG][fg] acceptCallDirectly — nav dispatched, current route now',
      navigationRef.getCurrentRoute()?.name);
  }
}

/**
 * When the user taps the ongoing-call foreground-service notification, bring the
 * active call screen back to front. The minimize button pushes a BottomTab on top;
 * we find the call screen in the stack and pop back to it.
 */
function navigateToActiveCallScreen(): void {
  if (!navigationRef.isReady()) {
    if (__DEV__) console.log('[HopeChat DEBUG][fg] navigateToActiveCallScreen — nav not ready');
    return;
  }
  const active = getActiveCall();
  if (__DEV__) console.log('[HopeChat DEBUG][fg] navigateToActiveCallScreen', { active });
  if (!active) return;
  const targetRoute = active.kind === 'video' ? 'VideoCall' : 'AudioCall';
  try {
    const state = navigationRef.getRootState();
    const routes = (state?.routes ?? []) as Array<{ name: string }>;
    // Search from the top: minimising pushes a BottomTab above the call screen,
    // and repeated minimise/return cycles can leave more than one call route in
    // the stack. The *last* one is the live screen.
    let callIdx = -1;
    for (let i = routes.length - 1; i >= 0; i -= 1) {
      if (routes[i]?.name === targetRoute) {
        callIdx = i;
        break;
      }
    }
    if (callIdx === -1) {
      // The user backed out of the call screen while the call kept running, so
      // the route is gone. Re-create it from the params the screen registered —
      // pushing it bare gave a screen with no room to join, which is why the
      // ongoing "connected" notification looked dead when tapped.
      const params = active.screenParams;
      if (__DEV__) {
        console.log('[HopeChat DEBUG][fg] navigateToActiveCallScreen — route not in stack, restoring', {
          targetRoute,
          params,
          routes: routes.map(r => r.name),
        });
      }
      if (params) {
        navigationRef.dispatch({
          ...StackActions.push(targetRoute, params),
          target: state?.key,
        });
      } else if (__DEV__) {
        console.warn('[HopeChat] active call has no screenParams — cannot restore screen');
      }
      return;
    }
    if (__DEV__) {
      console.log('[HopeChat DEBUG][fg] navigateToActiveCallScreen — popping back to existing route', {
        targetRoute, callIdx, popCount: routes.length - 1 - callIdx,
      });
    }
    const popCount = routes.length - 1 - callIdx;
    if (popCount > 0) {
      // Target the ROOT navigator explicitly. An untargeted StackActions.pop is
      // delivered to the focused navigator, which after backing out of the call
      // is a stack nested inside BottomTab — popping there would shuffle the
      // chat list and leave the call screen exactly where it was.
      navigationRef.dispatch({
        ...StackActions.pop(popCount),
        target: state?.key,
      });
    }
  } catch (e) {
    if (__DEV__) console.warn('[HopeChat] navigateToActiveCallScreen', e);
  }
}

/**
 * The tap may have been handled in the background JS context (app backgrounded)
 * or land as a cold-start initial notification — in both cases navigation only
 * becomes possible once we are foregrounded and mounted.
 */
const OPEN_CALL_MAX_ATTEMPTS = 20;

function openActiveCallScreenWhenReady(
  attempt = 0,
  notifData?: Record<string, string>,
): void {
  if (__DEV__ && attempt === 0) {
    console.log('[HopeChat DEBUG][fg] openActiveCallScreenWhenReady START', { notifData });
  }
  if (!navigationRef.isReady()) {
    if (attempt >= OPEN_CALL_MAX_ATTEMPTS) {
      if (__DEV__) console.log('[HopeChat DEBUG][fg] openActiveCallScreenWhenReady — gave up, nav never became ready');
      return;
    }
    setTimeout(() => openActiveCallScreenWhenReady(attempt + 1, notifData), 150);
    return;
  }

  if (getActiveCall()) {
    if (__DEV__) console.log('[HopeChat DEBUG][fg] openActiveCallScreenWhenReady — registry has active call, using fast path');
    navigateToActiveCallScreen();
    return;
  }

  /**
   * No registry entry. Two reasons, and BOTH must be handled or the tap does
   * nothing at all:
   *   1. the call is still connecting and hasn't registered yet — wait briefly;
   *   2. the call screen was unmounted (backed out of, or the process was
   *      restarted) and will never register — rebuild the screen from the room
   *      the notification carries.
   *
   * The previous version returned on `attempt > 20` at the top of the function,
   * which made the case-2 fallback below unreachable: after ~3 s of retries the
   * tap was silently dropped. That is exactly the "notification does nothing"
   * report — it only ever worked while the screen happened to still be mounted.
   */
  // When the notification names the room we do not need the full wait: a short
  // grace for a still-connecting call, then rebuild from the payload.
  const maxAttempts = notifData?.liveKitRoom ? 4 : OPEN_CALL_MAX_ATTEMPTS;
  if (attempt < maxAttempts) {
    setTimeout(() => openActiveCallScreenWhenReady(attempt + 1, notifData), 150);
    return;
  }
  /**
   * Last resort: the process was restarted, so nothing is registered and the
   * notification may not have carried the room either (older builds). The
   * on-disk mirror of the live call still has the params to re-enter it.
   */
  const persisted = readPersistedActiveCall();
  const fallbackData = notifData?.liveKitRoom
    ? notifData
    : persisted
      ? {
          liveKitRoom: persisted.liveKitRoom,
          callKind: persisted.kind,
          displayName: String(
            (persisted.screenParams?.displayName as string) ?? '',
          ),
        }
      : undefined;
  if (__DEV__) {
    console.log('[HopeChat DEBUG][fg] openActiveCallScreenWhenReady — retries exhausted, last-resort reconstruct', {
      notifData, persisted, fallbackData,
    });
  }
  navigateToCallFromNotificationData(fallbackData);
}

/**
 * Last-resort navigation when no call is registered: rebuild the call route
 * from what the ongoing notification carries.
 */
function navigateToCallFromNotificationData(
  data?: Record<string, string>,
): void {
  const liveKitRoom = String(data?.liveKitRoom ?? '').trim();
  if (__DEV__) {
    console.log('[HopeChat DEBUG][fg] navigateToCallFromNotificationData', {
      data, liveKitRoom, navReady: navigationRef.isReady(),
    });
  }
  if (!liveKitRoom || !navigationRef.isReady()) {
    if (__DEV__) console.log('[HopeChat DEBUG][fg] navigateToCallFromNotificationData ABORTED — no liveKitRoom or nav not ready');
    return;
  }
  const targetRoute =
    String(data?.callKind ?? '') === 'video' ? 'VideoCall' : 'AudioCall';
  try {
    const state = navigationRef.getRootState();
    const routes = (state?.routes ?? []) as Array<{ name: string }>;
    // The press can be delivered to BOTH the foreground and background handler.
    // Without this, the two would push two call screens onto the stack.
    if (routes.some(r => r.name === targetRoute)) {
      if (__DEV__) console.log('[HopeChat DEBUG][fg] navigateToCallFromNotificationData — route already in stack, delegating');
      navigateToActiveCallScreen();
      return;
    }
    // Prefer the exact params the screen was mounted with — they carry the
    // conversation id, avatar and group flag that a bare push payload lacks.
    const persisted = readPersistedActiveCall();
    const savedParams =
      persisted?.liveKitRoom === liveKitRoom ? persisted.screenParams : undefined;
    if (__DEV__) {
      console.log('[HopeChat DEBUG][fg] navigateToCallFromNotificationData — pushing', {
        targetRoute, savedParams, routes: routes.map(r => r.name),
      });
    }
    navigationRef.dispatch({
      ...StackActions.push(targetRoute, {
        ...(savedParams ?? {}),
        displayName:
          String(savedParams?.displayName ?? data?.displayName ?? ''),
        liveKitRoom,
        avatarUrl: (savedParams?.avatarUrl as string | null) ?? null,
        // NOT 'outgoing': this is a re-entry into a call already in progress.
        // Marking it outgoing restarts the ringback, the 60 s no-answer timer
        // and the "not connected" call-log row.
        callDirection: 'incoming' as const,
      }),
      target: state?.key,
    });
  } catch (e) {
    if (__DEV__) console.warn('[HopeChat] restore call from notification', e);
  }
}

/**
 * Hang up from the ongoing notification.
 *
 * Tears the call down locally AND tells the server, so the peer's phone stops
 * ringing / leaves the call. The server signal is the part that must always
 * run: when the call screen is unmounted there is no registry entry and no
 * LiveKit teardown to signal the peer, so without this the other end stayed in
 * the call indefinitely.
 */
async function hangUpOngoingCall(liveKitRoom: string): Promise<void> {
  if (__DEV__) console.log('[HopeChat DEBUG][fg] hangUpOngoingCall start', { liveKitRoom, hasActive: !!getActiveCall() });
  const pressedAt = Date.now();
  const active = getActiveCall();
  if (active && (!liveKitRoom || active.liveKitRoom === liveKitRoom)) {
    try {
      await endActiveCallForRemoteHangup(active.liveKitRoom);
      if (__DEV__) console.log('[HopeChat DEBUG][fg] endActiveCallForRemoteHangup OK');
    } catch (e) {
      if (__DEV__) console.log('[HopeChat DEBUG][fg] endActiveCallForRemoteHangup FAILED', e);
      /* the notification and server signal below still have to run */
    }
  } else if (__DEV__) {
    console.log('[HopeChat DEBUG][fg] hangUpOngoingCall — no matching active registry entry', {
      liveKitRoom,
      activeRoom: active?.liveKitRoom,
    });
  }
  try {
    await stopLiveKitCallForeground();
  } catch (e) { if (__DEV__) console.log('[HopeChat DEBUG][fg] stopLiveKitCallForeground FAILED', e); }
  const token = store.getState().auth.token;
  if (liveKitRoom && callEndSignalledSince(liveKitRoom, pressedAt)) return; // leaving already told the server
  if (liveKitRoom && token) {
    try {
      await notifyCallEndedByRoom({ token, liveKitRoom, reason: 'hangup' });
      if (__DEV__) console.log('[HopeChat DEBUG][fg] notifyCallEndedByRoom OK');
    } catch (e) {
      if (__DEV__) console.log('[HopeChat DEBUG][fg] notifyCallEndedByRoom FAILED', e);
    }
  } else if (__DEV__) {
    console.log('[HopeChat DEBUG][fg] hangUpOngoingCall skipped server notify — missing room or token', { liveKitRoom, hasToken: !!token });
  }
}

/**
 * Process a pending reject: emit the missed-call outcome so the server is
 * notified and sends a cancel FCM to the caller.
 */
function processRejectPayload(raw: Record<string, string>, opts: { live?: boolean } = {}): void {
  if (__DEV__) console.log('[HopeChat DEBUG][fg] processRejectPayload', raw);
  // Declined just now: always passed on, also late in the ring or on a phone whose clock is wrong.
  const parsed = parseIncomingCallPayload(raw, { anyAge: opts.live });
  if (!parsed) {
    if (__DEV__) console.log('[HopeChat DEBUG][fg] processRejectPayload — parseIncomingCallPayload returned null, aborting');
    return;
  }

  // NOTE: this used to bail out entirely when conversationId or callerId was
  // missing — `if (!parsed?.conversationId || !parsed?.callerId) return;` — so a
  // push without those fields dropped the WHOLE decline, server signal included,
  // and the caller kept ringing until the 60s timeout. Telling the server is the
  // part that must never be skipped, so it now runs off the room alone.
  const token = store.getState().auth.token;
  // A reject saved in the background is replayed on the next open: too late, it could stop a newer ring.
  if (parsed.isGroupCall && Date.now() - (parsed.sentAtMs ?? 0) < 60_000) {
    void notifyCallHandledHere({ token, liveKitRoom: parsed.liveKitRoom, outcome: 'declined' });
  }
  if (token && parsed.liveKitRoom && !parsed.isGroupCall) {
    // Room-keyed: the server resolves the peer from the room it recorded at
    // invite time, so no conversationId is required.
    void notifyCallEndedByRoom({ token, liveKitRoom: parsed.liveKitRoom })
      .then(() => { if (__DEV__) console.log('[HopeChat DEBUG][fg] processRejectPayload notifyCallEndedByRoom OK'); })
      .catch(e => { if (__DEV__) console.log('[HopeChat DEBUG][fg] processRejectPayload notifyCallEndedByRoom FAILED', e); });
  } else if (__DEV__) {
    console.log('[HopeChat DEBUG][fg] processRejectPayload — server notify skipped', {
      hasToken: !!token,
      liveKitRoom: parsed.liveKitRoom,
      isGroupCall: parsed.isGroupCall,
    });
  }

  // The missed-call row is best-effort and genuinely does need these ids.
  if (parsed.conversationId && parsed.callerId) {
    emitCallOutcome({
      conversationId: parsed.conversationId,
      callKind: parsed.callKind,
      variant: 'incoming_missed',
      peerUserId: parsed.callerId,
      peerDisplayName: parsed.displayName,
    });
  }
  dismissIncomingCallIfShowing(parsed.liveKitRoom);
}

/**
 * Tapping a message banner should land in that conversation, the way Messenger
 * does — not just open the app on whatever screen it left off.
 */
function openChatFromNotification(raw: Record<string, string>): boolean {
  if ((raw.type ?? '').toUpperCase() !== 'MESSAGE') return false;
  const chatId = notificationChatId(raw);
  if (!chatId) return false;

  // A message addressed to one of this user's pages belongs to that page's
  // inbox. Switch identity BEFORE navigating, or the thread opens in the
  // operator's personal context and replies go out as the wrong sender.
  const targetPage = notificationTargetPage(raw);
  if (targetPage?.id) {
    const current = store.getState().auth.activePage;
    if (String(current?.id ?? '') !== targetPage.id) {
      store.dispatch(
        setActivePage({
          id: targetPage.id,
          name: targetPage.name || current?.name || '',
          image: null,
        }),
      );
    }
  }
  const open = (attempt = 0) => {
    if (!navigationRef.isReady()) {
      if (attempt > 20) return;
      setTimeout(() => open(attempt + 1), 150);
      return;
    }
    if (isViewingChat(chatId)) return;
    try {
      navigationRef.dispatch(
        StackActions.push('Inbox', {
          conversationId: chatId,
          displayName: raw.sender_name ?? raw.senderName,
          avatarUrl: raw.sender_image ?? raw.senderImage ?? null,
        }),
      );
    } catch (e) {
      if (__DEV__) console.warn('[HopeChat] openChatFromNotification', e);
    }
  };
  open();
  return true;
}

function openFromNotificationData(
  raw: Record<string, string>,
  autoAccept = false,
): void {
  if (__DEV__) console.log('[HopeChat DEBUG][fg] openFromNotificationData', { raw, autoAccept });
  // চিরকুট: open the inbox on that note.
  if (String(raw?.type ?? '').toUpperCase() === 'CHIRKUT') {
    const params = { id: raw.chirkutId, pageId: raw.pageId };
    if (navigationRef.isReady()) (navigationRef as any).navigate('Chirkut', params);
    else setTimeout(() => navigationRef.isReady() && (navigationRef as any).navigate('Chirkut', params), 800);
    return;
  }
  // An invitation to a group: answered in Requests.
  if (String(raw?.type ?? '').toUpperCase() === 'HOPECHAT_GROUP_INVITE') {
    const go = () => { if (navigationRef.isReady()) (navigationRef as any).navigate('MessageRequests'); };
    if (navigationRef.isReady()) go();
    else setTimeout(go, 800);
    return;
  }
  // The official HopeChat account has its own read-only screen, not a chat.
  if (String(raw?.type ?? '').toUpperCase() === 'OFFICIAL_UPDATE') {
    const go = () => { if (navigationRef.isReady()) (navigationRef as any).navigate('OfficialChat'); };
    if (navigationRef.isReady()) go();
    else setTimeout(go, 800);
    return;
  }
  // Tapped while it rang, so its age does not matter.
  let parsed = parseIncomingCallPayload(raw, { anyAge: true });
  if (!parsed && raw.liveKitRoom) {
    parsed = parseIncomingCallPayload({ ...raw, type: INCOMING_CALL_MESSAGE_TYPE }, { anyAge: true });
  }
  if (!parsed) {
    if (__DEV__) console.log('[HopeChat DEBUG][fg] openFromNotificationData — not a call payload, falling back to chat open');
    openChatFromNotification(raw);
    return;
  }
  if (autoAccept) {
    void acceptCallDirectly(parsed);
  } else {
    navigateIncomingCall(parsed);
  }
}

/**
 * True when the user is already reading the chat the notification belongs to —
 * banner-ing a message that is visible on screen would be noise.
 */
function isViewingChat(chatId: string): boolean {
  if (!chatId || !navigationRef.isReady()) return false;
  const current = navigationRef.getCurrentRoute();
  if (current?.name !== 'Inbox') return false;
  const params = current.params as { conversationId?: string } | undefined;
  return String(params?.conversationId ?? '') === String(chatId);
}

/**
 * Guards the notifee foreground-event subscription so at most one is ever
 * live, no matter how many times the effect below re-runs (a remount, a
 * second listener mounted before the first unmounted, or — in a dev build —
 * a Fast Refresh that re-executes the effect without the native side
 * releasing the previous subscription). Without this, two live subscriptions
 * both fire for a single notification tap, so a "Hang up" or "Accept" press
 * runs `room.disconnect()` / the accept navigation TWICE concurrently — two
 * overlapping LiveKit/WebRTC teardown-or-join calls racing on the same
 * native room is consistent with the native SIGSEGV crash seen when an
 * incoming call arrived while the app was already busy.
 */
let releasePreviousForegroundSubscription: (() => void) | undefined;

/**
 * Registers FCM + Notifee listeners while the user is signed in.
 * Posts the device FCM token to `POST /api/v1/users/fcm-token` so the server can reach this device for incoming calls.
 */
const IncomingCallListener = () => {
  const loggedIn = useAppSelector(selectHopeChatLoggedIn);

  // ── Socket.IO for instant call signaling ──────────────────────────────────
  // Primary channel: sub-100ms delivery when app is foregrounded.
  // FCM remains the fallback for backgrounded/offline devices.
  useEffect(() => {
    if (!loggedIn) return;
    const token = store.getState().auth.token;
    if (!token) return;

    // Pass userId so the socket joins `user_${userId}` and receives personal events
    // (call_cancelled, call_ringing) emitted by the server via io.to(`user_${id}`).
    const authState = store.getState().auth;
    const userId = authState.profile?.userId || String(authState.giftedChatUser?._id ?? '');
    callSocket.connect(token, userId || undefined);

    const unsubIncoming = callSocket.onIncomingCall(data => {
      // Live connection: nothing old arrives here, and a phone with a wrong clock must still ring.
      const parsed = parseIncomingCallPayload(data, { anyAge: true });
      if (!parsed) return;

      // Acknowledge to the caller that this device received the call and is ringing.
      // This lets the caller's UI switch from "Calling…" to "Ringing…" accurately.
      if (parsed.callerId && parsed.liveKitRoom) {
        callSocket.emitCallRinging(parsed.liveKitRoom, parsed.callerId);
      }

      // Socket path: tear down any existing call BEFORE navigating so the user
      // never sees two call screens simultaneously. await ensures the old room
      // is disconnected and its audio session released before the ringing UI appears.
      const active = getActiveCall();
      // GLARE: both sides dialled each other at the same moment. Room names are
      // derived from the sorted user-id pair, so both computed the SAME room and
      // are already joining each other — this "incoming call" is our own call
      // seen from the other side. Ignore it; ringing here would throw the user
      // out of the call they are already in.
      if (active && active.liveKitRoom === parsed.liveKitRoom) return;
      // A DIFFERENT call while on one: offer it as call waiting rather than
      // tearing the live conversation down without asking.
      if (active) {
        noteCallInvite(parsed.liveKitRoom, parsed.sentAtMs);
        emitCallWaiting(parsed);
        return;
      }
      navigateIncomingCall(parsed);
    });

    const unsubCancelled = callSocket.onCallCancelled(data => {
      handleCallCancelled(data);
    });

    // A push that arrived while the app was in the background (the socket may be asleep).
    const bgCancelled = DeviceEventEmitter.addListener(BACKGROUND_CALL_CANCELLED_EVENT, handleCallCancelled);
    // Answered in the app: the same call's CallKit ring on this iPhone must stop as well.
    const takenHere = DeviceEventEmitter.addListener(CALL_TAKEN_HERE_EVENT, (room: string) =>
      endCallKitCallsForRoom(room, 'answered'),
    );

    return () => {
      bgCancelled.remove();
      takenHere.remove();
      unsubIncoming();
      unsubCancelled();
      callSocket.disconnect();
    };
  }, [loggedIn]);

  useEffect(() => {
    if (!loggedIn) return;

    // Publish this device's PUBLIC encryption keys first, before any push setup.
    // Push registration can hang or fail (notifications off, no APNs, cold
    // network); a device whose keys never upload never reports protocol 2, so
    // peers would keep sending it legacy HC1. Cheap after the first run: the
    // server upserts and one-time prekeys only top up when low.
    {
      const apiToken = store.getState().auth.token;
      if (apiToken) {
        // Then pick up any group sender keys (HCG2) that arrived while away.
        void publishKeys(apiToken).then(() => syncSenderKeys(apiToken));
        void startHistory(apiToken, userIdFromBlob(store.getState().auth.hopenityBlob));
        void sendWaitingTimers(apiToken);
      }
    }

    const messaging = getMessaging(getApp());

    let unsubTokenRefresh: (() => void) | undefined;
    const registerRetryTimers: ReturnType<typeof setTimeout>[] = [];

    /**
     * Registering the device token is what puts it in `hopechat_fcm_tokens`
     * server-side. Until that succeeds the backend has no HopeChat token for this
     * user and every call push falls back to the legacy (Hopenity) pool — the
     * call then surfaces as a notification in the wrong app. A single silent
     * attempt was not enough: the first try can 401 while auth is still settling,
     * or fail on a cold network, and nothing retried until the next foreground.
     */
    const REGISTER_RETRY_DELAYS_MS = [2_000, 8_000, 30_000];

    const syncFcmToBackend = async (attempt = 0): Promise<void> => {
      const apiToken = store.getState().auth.token;
      if (!apiToken) return;
      let ok = false;
      try {
        const fcm = await getToken(messaging);
        if (fcm) {
          const r = await postFcmTokenToHopenity(apiToken, fcm);
          ok = r.ok;
          if (!r.ok) {
            console.warn('[HopeChat] FCM token registration failed HTTP', r.status);
          }
        }
      } catch (e) {
        // Normal until iOS has registered the phone (and always on a simulator without push): retried below.
        if ((e as { code?: string })?.code !== 'messaging/unregistered') console.warn('[HopeChat] FCM getToken / register', e);
      }

      if (ok) return;
      const delay = REGISTER_RETRY_DELAYS_MS[attempt];
      if (delay == null) return; // give up until the next foreground / network regain
      registerRetryTimers.push(
        setTimeout(() => {
          void syncFcmToBackend(attempt + 1);
        }, delay),
      );
    };

    const unsubNet = NetInfo.addEventListener(state => {
      if (state.isConnected && state.isInternetReachable !== false) {
        consumePendingIncomingCall();
        // Network came back (very often right after a dropped call) — make sure
        // the signaling socket is alive again, otherwise the next incoming call
        // only arrives via the slower FCM path, or not at all.
        const auth = store.getState().auth;
        callSocket.ensureConnected(
          auth.token,
          auth.profile?.userId || String(auth.giftedChatUser?._id ?? ''),
        );
        void syncFcmToBackend();
      }
    });

    const consumePending = () => {
      consumePendingIncomingCall();
      // Opened from the call notification, the lock screen, or the app icon while it rings.
      const ringingNow = readRingingAndroidCall();
      const answeredNow = consumePendingAutoAcceptData();
      void ringingNow.then(data => {
        const ringing = parseIncomingCallPayload(data, { anyAge: true });
        if (ringing) navigateIncomingCall(ringing);
      });
      void answeredNow.then(json => {
        if (__DEV__) console.log('[HopeChat DEBUG][fg] consumePendingAutoAcceptData ->', json);
        if (!json) return;
        try {
          const parsed = parseIncomingCallPayload(
            JSON.parse(json) as Record<string, string>,
            { anyAge: true },
          );
          // Guard: if a call_cancelled FCM already arrived in-process, don't
          // join a dead LiveKit room.
          if (!parsed || isCallCancelled(parsed.liveKitRoom, parsed.sentAtMs)) {
            if (__DEV__) console.log('[HopeChat DEBUG][fg] pending auto-accept dropped', { parsed, cancelled: parsed && isCallCancelled(parsed.liveKitRoom) });
            return;
          }
          void acceptCallDirectly(parsed);
        } catch (e) { if (__DEV__) console.log('[HopeChat DEBUG][fg] pending auto-accept parse FAILED', e); }
      });
      void Promise.all([consumePendingRejectData(), ringingNow, answeredNow]).then(([json, ringing, answered]) => {
        if (!json) return;
        try {
          const declined = JSON.parse(json) as Record<string, string>;
          const answeredCall = answered ? (JSON.parse(answered) as Record<string, string>) : null;
          const room = declined.liveKitRoom || declined.room;
          // They called again and that call is ringing, answered or running: leave it alone.
          if (getActiveCall()?.liveKitRoom === room || isDeclineOutdated(declined, [ringing, answeredCall])) return;
          processRejectPayload(declined);
        } catch { /* */ }
      });
    };

    // The ongoing-call notification was tapped. This fires whichever context
    // received the press, and — unlike the AppState listener below — it does not
    // require the app to have been backgrounded first. Backing out of the call
    // screen leaves the app 'active', so this is the path that actually runs in
    // the "I'm still in the app, tap the notification to get back" case.
    const unsubOpenCall = DeviceEventEmitter.addListener(
      OPEN_ACTIVE_CALL_EVENT,
      (pending?: PendingCallScreenData) => {
        // Clear the flag so the AppState/mount paths do not fire a second time.
        consumePendingOpenActiveCall();
        const data = consumePendingOpenActiveCallData() ?? pending;
        openActiveCallScreenWhenReady(0, data ?? undefined);
      },
    );

    const answeredNatively = DeviceEventEmitter.addListener('hopechat:native_call_answered_v1', consumePending);

    const unsubAppState = AppState.addEventListener('change', next => {
      {
        const { token: apiToken, hopenityBlob } = store.getState().auth;
        if (next === 'active' && apiToken) {
          void startHistory(apiToken, userIdFromBlob(hopenityBlob));
          void sendWaitingTimers(apiToken);
        } else if (next === 'background') void syncNow();
      }
      if (next === 'active') {
        consumePending();
        // Ongoing-call notification was tapped while backgrounded.
        if (consumePendingOpenActiveCall()) {
        // Pass the recorded call through, so a screen that is no longer in the
        // stack can still be rebuilt rather than the tap doing nothing.
        openActiveCallScreenWhenReady(0, consumePendingOpenActiveCallData() ?? undefined);
      }
        const auth = store.getState().auth;
        callSocket.ensureConnected(
          auth.token,
          auth.profile?.userId || String(auth.giftedChatUser?._id ?? ''),
        );
        void syncFcmToBackend();
      }
    });

    let unsubMessage: undefined | (() => void);
    let unsubOpenedApp: undefined | (() => void);
    let unsubNotifee: undefined | (() => void);

    void (async () => {
      // Each step on its own: a failed APNs registration (no network, the
      // simulator) must never skip the permission prompt, or local
      // notifications (reminders, message banners) can never show.
      // Registration can also hang (never settle), so each step gets a cap.
      const capped = (p: Promise<unknown>) =>
        Promise.race([
          p.catch(() => {}),
          new Promise(resolve => setTimeout(resolve, 8_000)),
        ]);
      if (Platform.OS === 'ios') {
        await capped(registerDeviceForRemoteMessages(messaging));
      }

      await capped(requestPermission(messaging));
      const nSettings = await notifee.requestPermission({
        alert: true,
        sound: true,
        badge: true,
      });
      if (
        Platform.OS === 'ios' &&
        nSettings.authorizationStatus === AuthorizationStatus.DENIED
      ) {
        /* Incoming UI still mounts; ringing may rely on vibrations / Android channel */
      }

      // Detect device settings that silently break background calls
      // (notifications off, battery optimization) and guide the user to fix
      // them — the same prompts WhatsApp shows. Delayed so it never competes
      // with the OS permission dialog above.
      setTimeout(() => {
        void ensureCallReliability();
      }, 4_000);

      await syncFcmToBackend();

      unsubTokenRefresh = onTokenRefresh(messaging, async newToken => {
        const apiToken = store.getState().auth.token;
        if (apiToken && newToken) {
          await postFcmTokenToHopenity(apiToken, newToken);
        }
      });

      unsubMessage = onMessage(messaging, async remoteMessage => {
        const data = normalizeFcmData(remoteMessage.data);

        // Call cancelled (answered on another device or caller hung up).
        const isCancelled =
          data.type === CALL_CANCELLED_MESSAGE_TYPE ||
          data.type === 'call_cancel' ||
          data.cancelled === '1' ||
          data.cancelled === 'true';
        if (isCancelled) {
          handleCallCancelled(data);
          return;
        }

        // The push expires by itself after a minute; the phone's own clock may be wrong.
        const parsed = parseIncomingCallPayload(data, { anyAge: true });
        if (parsed) {
          // Tear down any existing call before navigating so the user never sees
          // two call screens at once (mirrors the socket path above).
          const active = getActiveCall();
          // Same glare rule as the socket path above.
          if (active && active.liveKitRoom === parsed.liveKitRoom) {
            /* our own call, seen from the other side — ignore */
          } else if (active) {
            noteCallInvite(parsed.liveKitRoom, parsed.sentAtMs);
            emitCallWaiting(parsed);
          } else {
            navigateIncomingCall(parsed);
            // This copy came by push, so our socket may not be up to ack it.
            if (parsed.liveKitRoom && !isCallCancelled(parsed.liveKitRoom, parsed.sentAtMs)) {
              void notifyCallRinging({
                token: store.getState().auth.token,
                liveKitRoom: parsed.liveKitRoom,
              });
            }
          }
        } else {
          void confirmPushDelivered(data);
          // Non-call notification (new chat message, request, etc.) — refresh inbox.
          if (Object.keys(data).length > 0) {
            DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
          }
          // Foreground messages used to be silent: FCM only auto-displays while
          // backgrounded, so an incoming chat produced no banner at all. Render
          // the same Messenger-style notification here, unless the user is
          // already looking at that conversation.
          if (!isViewingChat(notificationChatId(data))) {
            void displayMessagingNotification(data).catch(e =>
              console.error('[HopeChat FG] displayMessagingNotification failed — message notification dropped:', e),
            );
          }
          if (__DEV__ && Object.keys(data).length > 0) {
            console.log(
              '[HopeChat] FCM non-call message → reloading chat list',
              Object.keys(data),
            );
          }
        }
      });

      unsubOpenedApp = onNotificationOpenedApp(messaging, remoteMessage => {
        const data = normalizeFcmData(remoteMessage?.data);
        // Always refresh inbox when opening from a notification (could be a new message).
        DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
        openFromNotificationData(data);
      });

      const initial = await getInitialNotification(messaging);
      if (initial?.data) {
        openFromNotificationData(normalizeFcmData(initial.data));
      }

      const notInitial = await notifee.getInitialNotification();
      if (notInitial?.notification?.id === ONGOING_NOTIFICATION_ID) {
        openActiveCallScreenWhenReady(
          0,
          notInitial.notification.data as Record<string, string> | undefined,
        );
      } else if (notInitial?.notification?.data) {
        const wasAcceptButton = notInitial.pressAction?.id === 'accept';
        openFromNotificationData(
          notInitial.notification.data as Record<string, string>,
          wasAcceptButton,
        );
      }

      // Release any subscription a previous mount/effect-run left behind
      // BEFORE creating a new one — see releasePreviousForegroundSubscription
      // above. This is what actually enforces the single-listener invariant;
      // registering first and releasing on cleanup still leaves a window
      // where two are simultaneously live.
      releasePreviousForegroundSubscription?.();
      unsubNotifee = notifee.onForegroundEvent(({ type, detail }) => {
        if (__DEV__) {
          console.log('[HopeChat DEBUG][fg] notifee.onForegroundEvent', {
            type,
            actionId: detail.pressAction?.id,
            notifId: detail.notification?.id,
          });
        }
        // Action buttons (Hang up / Accept / Reject) can fire as ACTION_PRESS
        // instead of being folded into PRESS. Only handling PRESS silently
        // dropped every button tap — the plain body tap (PRESS) kept working,
        // which is why the buttons looked dead while tapping the notification
        // body did nothing either (it hits the ONGOING/default branch below).
        if (type !== EventType.PRESS && type !== EventType.ACTION_PRESS) return;

        // "Hang up" on the in-progress call notification.
        if (detail.pressAction?.id === HANGUP_ACTION_ID) {
          // Ends the room AND leaves the call screen, and the registry's
          // teardown signals the peer over both channels.
          //
          // The registry is the preferred source, but it is EMPTY whenever the
          // call screen is not mounted — during connect, and after the user
          // backs out of a running call. Falling back to the room the
          // notification carries is what makes Hang up work in exactly those
          // cases, where previously it silently did nothing on both ends.
          const notifRoom = String(
            (detail.notification?.data as Record<string, string> | undefined)
              ?.liveKitRoom ?? '',
          ).trim();
          const room = getActiveCall()?.liveKitRoom || notifRoom;
          void hangUpOngoingCall(room);
          return;
        }

        // Ongoing call notification tapped — bring the active call screen back into view.
        if (detail.notification?.id === ONGOING_NOTIFICATION_ID) {
          openActiveCallScreenWhenReady(
            0,
            detail.notification?.data as Record<string, string> | undefined,
          );
          return;
        }

        if (!detail.notification?.data) return;
        const actionId = detail.pressAction?.id;
        const data = detail.notification.data as Record<string, string>;

        if (actionId === 'reject') {
          // Reject pressed while app is in foreground — decline immediately.
          stopIncomingCallRingtone();
          void cancelAndroidIncomingCallNotification();
          processRejectPayload(data, { live: true });
          return;
        }

        openFromNotificationData(data, actionId === 'accept');
      });
      releasePreviousForegroundSubscription = unsubNotifee;

      // Also consume on initial mount — the AppState 'change' listener doesn't fire
      // if the app launches directly into the 'active' state (cold-start via notification tap).
      consumePending();
      if (consumePendingOpenActiveCall()) {
        // Pass the recorded call through, so a screen that is no longer in the
        // stack can still be rebuilt rather than the tap doing nothing.
        openActiveCallScreenWhenReady(0, consumePendingOpenActiveCallData() ?? undefined);
      }
    })().catch(() => undefined);

    return () => {
      registerRetryTimers.forEach(clearTimeout);
      unsubTokenRefresh?.();
      unsubNet();
      unsubAppState.remove();
      answeredNatively.remove();
      unsubOpenCall.remove();
      unsubMessage?.();
      unsubOpenedApp?.();
      unsubNotifee?.();
      // Only clear the module-level slot if it's still ours — a newer
      // mount may already have replaced it (e.g. Fast Refresh running this
      // cleanup after the next effect already registered).
      if (releasePreviousForegroundSubscription === unsubNotifee) {
        releasePreviousForegroundSubscription = undefined;
      }
    };
  }, [loggedIn]);

  // ── iOS VoIP (PushKit) + CallKit ────────────────────────────────────────────
  // Regular FCM/APNs pushes are throttled by iOS whenever the app is
  // backgrounded and are NOT delivered at all once the app has been force-quit
  // — a VoIP push is the only kind Apple guarantees near-instant delivery for
  // in that state, in exchange for immediately reporting the call to CallKit
  // (done natively in AppDelegate.swift, before JS is even guaranteed to be
  // running). This effect handles everything JS-side needs: registering the
  // VoIP token with the backend, and answering/declining from the native
  // CallKit UI (lock screen, Recents) by driving the exact same
  // acceptCallDirectly / processRejectPayload paths the FCM flow uses.
  useEffect(() => {
    if (!loggedIn || Platform.OS !== 'ios') return;
    // No CallKit in China (decided natively in AppDelegate; see callKitAllowedKey).
    // Calls there arrive as normal pushes and ring in the app, as on Android.
    if (Settings.get('hc_callkit_allowed') === false || Settings.get('hc_callkit_allowed') === 0) return;

    RNCallKeep.setup({
      ios: {
        appName: 'HopeChat',
        supportsVideo: true,
        includesCallsInRecents: true,
        // No ringtoneSound: CallKit then plays the person's own ringtone.
      },
      android: {
        alertTitle: '',
        alertDescription: '',
        cancelButton: '',
        okButton: '',
        additionalPermissions: [],
      },
    }).catch(() => undefined);

    let gone = false;
    let sentToken = '';
    const tokenTimers: ReturnType<typeof setTimeout>[] = [];
    const TOKEN_RETRY_MS = [2_000, 8_000, 30_000, 120_000];
    // Without this token on the server a closed iPhone never rings, so one failed try is not the end.
    const syncVoipToken = async (token: string | null, attempt = 0): Promise<void> => {
      const apiToken = store.getState().auth.token;
      if (gone || !token || !apiToken || sentToken === token) return;
      rememberVoipToken(token);
      if ((await postVoipTokenToHopenity(apiToken, token)).ok) {
        sentToken = token;
        return;
      }
      const delay = TOKEN_RETRY_MS[attempt];
      if (delay != null) tokenTimers.push(setTimeout(() => void syncVoipToken(token, attempt + 1), delay));
    };

    const onVoipPush = (rawPayload: object) => {
      // Same shape as the FCM `incoming_call` data, so both share every handler below.
      const data: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawPayload as Record<string, unknown>)) {
        data[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
      const parsed = parseIncomingCallPayload(data, { anyAge: true });
      if (!data.uuid || !parsed) return;
      const note = noteVoipPush(data.uuid, data);
      noteCallInvite(data.liveKitRoom || data.room, callPayloadSentAtMs(data));
      if (note === 'seen') return;
      if (note === 'answer') {
        void acceptCallDirectly(parsed);
        return;
      }
      const { liveKitRoom, sentAtMs } = parsed;
      if (isCallCancelled(liveKitRoom, sentAtMs) || isCallAnswered(liveKitRoom, sentAtMs)) {
        // The ring push lost the race: iOS has already started ringing for a call that is over.
        const taken = isCallAnswered(liveKitRoom, sentAtMs) || wasCallHandledElsewhere(liveKitRoom, sentAtMs);
        endCallKitCallsForRoom(liveKitRoom, taken ? 'answered' : 'remote');
        return;
      }
      // AppDelegate already told CallKit; this is the app's own ring screen under it.
      navigateIncomingCall(parsed);
      void notifyCallRinging({ token: store.getState().auth.token, liveKitRoom });
      void watchVoipRing(data.uuid, data);
    };

    const onCallKitAnswer = (uuid: string) => {
      const raw = noteCallKitAnswer(uuid);
      if (raw) void acceptCallDirectly(parseIncomingCallPayload(raw, { anyAge: true }));
    };

    const onCallKitEnd = (uuid: string) => {
      const end = noteCallKitEnd(uuid);
      if (end?.kind === 'decline') {
        // Before the server confirms: a late copy must not ring again.
        const room = end.data.liveKitRoom || end.data.room;
        if (room) markCallCancelled(room, callPayloadSentAtMs(end.data));
        stopIncomingCallRingtone();
        processRejectPayload(end.data, { live: true });
      } else if (end) {
        void hangUpOngoingCall(end.room);
      }
    };

    /**
     * Both libraries keep what happened before JavaScript was ready and hand it over in one event.
     * On a cold start that is everything: the token, the push and the answer.
     */
    type Buffered = Array<{ name: string; data: unknown }>;
    RNVoipPushNotification.addEventListener('didLoadWithEvents', events => {
      for (const { name, data } of (events ?? []) as Buffered) {
        if (name === 'RNVoipPushRemoteNotificationsRegisteredEvent') void syncVoipToken(String(data));
        else if (name === 'RNVoipPushRemoteNotificationReceivedEvent') onVoipPush(data as object);
      }
    });
    RNVoipPushNotification.addEventListener('register', token => void syncVoipToken(token));
    RNVoipPushNotification.addEventListener('notification', onVoipPush);
    // Signing in to another account does not bring a new token: send the one this phone has.
    void syncVoipToken(readLastKnownVoipToken());

    const earlySub = RNCallKeep.addEventListener('didLoadWithEvents', events => {
      for (const { name, data } of (events ?? []) as unknown as Buffered) {
        const uuid = String((data as { callUUID?: string } | null)?.callUUID ?? '');
        if (name === 'RNCallKeepPerformAnswerCallAction') onCallKitAnswer(uuid);
        else if (name === 'RNCallKeepPerformEndCallAction') onCallKitEnd(uuid);
      }
      RNCallKeep.clearInitialEvents();
    });
    const answerSub = RNCallKeep.addEventListener('answerCall', ({ callUUID }) => onCallKitAnswer(callUUID));
    const endSub = RNCallKeep.addEventListener('endCall', ({ callUUID }) => onCallKitEnd(callUUID));
    // iOS keeps showing the call as running until it is told that it ended.
    const unsubGone = onActiveCallGone(room => {
      for (const uuid of takeCallsForRoom(room)) endCallKitCall(uuid, 'remote');
    });

    return () => {
      gone = true;
      tokenTimers.forEach(clearTimeout);
      RNVoipPushNotification.removeEventListener('didLoadWithEvents');
      RNVoipPushNotification.removeEventListener('register');
      RNVoipPushNotification.removeEventListener('notification');
      earlySub?.remove();
      answerSub?.remove();
      endSub?.remove();
      unsubGone();
    };
  }, [loggedIn]);

  useEffect(() => {
    if (!__DEV__ || !loggedIn) return;

    (
      globalThis as {
        __HOPE_CHAT_SIMULATE_INCOMING_CALL__?: () => void;
      }
    ).__HOPE_CHAT_SIMULATE_INCOMING_CALL__ = () => {
      navigateIncomingCall({
        callKind: 'audio',
        liveKitRoom: 'dev_incoming_demo',
        displayName: 'Test caller',
        callerId: 'dev',
      });
    };

    return () => {
      const g = globalThis as {
        __HOPE_CHAT_SIMULATE_INCOMING_CALL__?: () => void;
      };
      if (g.__HOPE_CHAT_SIMULATE_INCOMING_CALL__) {
        delete g.__HOPE_CHAT_SIMULATE_INCOMING_CALL__;
      }
    };
  }, [loggedIn]);

  return <CallReliabilityPrompt />;
};

export default IncomingCallListener;

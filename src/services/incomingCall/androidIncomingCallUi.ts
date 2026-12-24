import { Platform } from 'react-native';
import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidVisibility,
} from '@notifee/react-native';

import { INCOMING_CALL_MESSAGE_TYPE, type IncomingCallPayload } from './payload';

/** Bump when channel semantics change (channels are mostly immutable once created). */
export const INCOMING_CALL_ANDROID_CHANNEL_ID = 'incoming_calls_v4';
const OLD_INCOMING_CALL_CHANNEL_ID = 'incoming_calls_v3';

/** Single slot so ringing updates Replace previous rather than stacking. */
export const INCOMING_CALL_NOTIFICATION_ID = 'hopechat_incoming_call';

const MAIN_COMPONENT_NAME = 'hopeChat';

export async function ensureIncomingCallAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await notifee.deleteChannel(OLD_INCOMING_CALL_CHANNEL_ID);
  } catch {
    /* a leftover channel is only cosmetic */
  }
  // No `sound`: the native module loops hc_ringtone (and obeys the ringer
  // mode), so a channel sound would ring on top of it.
  await notifee.createChannel({
    id: INCOMING_CALL_ANDROID_CHANNEL_ID,
    name: 'Incoming calls',
    description: 'High-priority ringing for incoming voice and video calls',
    importance: AndroidImportance.HIGH,
    vibration: true,
    lights: true,
    bypassDnd: true,
    visibility: AndroidVisibility.PUBLIC,
    vibrationPattern: [400, 800, 400, 800],
  });
}

/**
 * Tray + heads-up + full-screen intent (where OS + user permit). Used when JS is headless /
 * activity not visible — mirrors typical dialer UX.
 */
export async function displayAndroidIncomingCallNotification(
  parsed: IncomingCallPayload,
): Promise<void> {
  if (Platform.OS !== 'android') return;
  await ensureIncomingCallAndroidChannel();

  const isGroupRing = Boolean(parsed.isGroupCall && parsed.groupName);
  await notifee.displayNotification({
    id: INCOMING_CALL_NOTIFICATION_ID,
    title: isGroupRing
      ? parsed.groupName
      : parsed.callKind === 'video'
      ? 'Incoming video call'
      : 'Incoming voice call',
    body: isGroupRing
      ? `${parsed.displayName} started a call in ${parsed.groupName}`
      : parsed.displayName,
    data: {
      type: INCOMING_CALL_MESSAGE_TYPE,
      liveKitRoom: parsed.liveKitRoom,
      callKind: parsed.callKind,
      displayName: parsed.displayName,
      callerId: parsed.callerId ?? '',
      conversationId: parsed.conversationId ?? '',
      avatarUrl: parsed.avatarUrl ?? '',
      // When it rang: tells a cancel or "answered elsewhere" for this call from one for an older call.
      ts: parsed.sentAtMs != null ? String(parsed.sentAtMs) : '',
      // Group fields — a notification tap re-parses this data, so the ring
      // screen keeps the group identity even on cold start.
      isGroupCall: isGroupRing ? 'true' : '',
      groupName: parsed.groupName ?? '',
      groupPhotoUrl: parsed.groupPhotoUrl ?? '',
    },
    android: {
      channelId: INCOMING_CALL_ANDROID_CHANNEL_ID,
      smallIcon: 'ic_stat_notification',
      /**
       * Caller photo (group photo for a group ring). Notifee fetches the remote
       * URL itself; the launcher icon is the fallback so the ring never shows an
       * empty circle when the URL is missing or fails to load.
       */
      largeIcon:
        (isGroupRing ? parsed.groupPhotoUrl || parsed.avatarUrl : parsed.avatarUrl) ||
        'ic_launcher',
      circularLargeIcon: true,
      category: AndroidCategory.CALL,
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      ongoing: true,
      autoCancel: false,
      lightUpScreen: true,
      pressAction: {
        id: 'default',
        launchActivity: 'default',
      },
      fullScreenAction: {
        id: 'hope_incoming_fullscreen',
        launchActivity: 'default',
        mainComponent: MAIN_COMPONENT_NAME,
      },
      actions: [
        {
          title: 'Decline',
          pressAction: { id: 'reject' },
        },
        {
          title: 'Accept',
          pressAction: { id: 'accept', launchActivity: 'default' },
        },
      ],
      vibrationPattern: [400, 800, 400, 800],
    },
  });
}

export async function cancelAndroidIncomingCallNotification(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await notifee.cancelNotification(INCOMING_CALL_NOTIFICATION_ID);
}

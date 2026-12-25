import { NativeModules, Platform } from 'react-native';
import { INCOMING_CALL_MESSAGE_TYPE, type IncomingCallPayload } from './payload';

/**
 * Channel of the native call notification. Created and used by HopeChatIncomingCall.kt, which also
 * explains how a call shows when notifications are off; keep both in step.
 */
export const INCOMING_CALL_ANDROID_CHANNEL_ID = 'incoming_calls_v5';

type NativeCall = {
  showIncomingCall?: (json: string) => Promise<boolean>;
  getRingingCall?: () => Promise<string | null>;
  hideIncomingCallNotification?: () => void;
  cancelIncomingCall?: (room: string, sentAt: number, handledElsewhere: boolean) => void;
};

const native =
  Platform.OS === 'android' ? (NativeModules.HopeChatCallRingtone as NativeCall | undefined) : undefined;

/**
 * Rings through the phone's own call screen: Answer and Decline, full screen when locked. The push
 * receiver normally did this already, before JavaScript was running; then it is a no-op.
 * False when the call must not ring: it is over, or already answered or declined on this phone.
 */
export async function displayAndroidIncomingCallNotification(
  parsed: IncomingCallPayload,
): Promise<boolean> {
  const data = {
    type: INCOMING_CALL_MESSAGE_TYPE,
    liveKitRoom: parsed.liveKitRoom,
    callKind: parsed.callKind,
    displayName: parsed.displayName,
    callerId: parsed.callerId ?? '',
    conversationId: parsed.conversationId ?? '',
    avatarUrl: parsed.avatarUrl ?? '',
    ts: parsed.sentAtMs != null ? String(parsed.sentAtMs) : '',
    isGroupCall: parsed.isGroupCall && parsed.groupName ? 'true' : '',
    groupName: parsed.groupName ?? '',
    groupPhotoUrl: parsed.groupPhotoUrl ?? '',
  };
  return (await native?.showIncomingCall?.(JSON.stringify(data))) ?? false;
}

/** The invite this phone is ringing for now, when the app opens while it rings. */
export async function readRingingAndroidCall(): Promise<Record<string, string> | null> {
  try {
    const json = await native?.getRingingCall?.();
    return json ? (JSON.parse(json) as Record<string, string>) : null;
  } catch {
    return null;
  }
}

/** Takes the notification down. The ring itself goes on until `stopIncomingCallRingtone`. */
export async function cancelAndroidIncomingCallNotification(): Promise<void> {
  native?.hideIncomingCallNotification?.();
}

/** The caller gave up, or another phone took the call: ends the ring for this call only. */
export function cancelAndroidRing(room: string, sentAtMs?: number, handledElsewhere = false): void {
  if (room) native?.cancelIncomingCall?.(room, sentAtMs ?? 0, handledElsewhere);
}

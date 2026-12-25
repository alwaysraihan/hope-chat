/**
 * FCM/APNs data payload keys your backend should send for incoming calls.
 *
 * Android (app killed / background): use a **data** message (not notification-only) with
 * `android.priority: "high"` so `setBackgroundMessageHandler` can show the ringing tray + full-screen intent.
 */
export type IncomingCallPayload = {
  callKind: 'audio' | 'video';
  /** LiveKit room name (matches existing call screens) */
  liveKitRoom: string;
  displayName: string;
  callerId?: string;
  /** Caller profile image URL when push includes it */
  avatarUrl?: string;
  /** Optional chat id for missed-call timeline rows */
  conversationId?: string;
  /** When true IncomingCallScreen skips the ringing UI and accepts immediately */
  autoAccept?: boolean;
  /** Group call — ring screen shows the group name instead of the caller */
  isGroupCall?: boolean;
  groupName?: string;
  groupPhotoUrl?: string;
  /**
   * Server send-time (ms). The LiveKit room name is DETERMINISTIC per pair, so
   * "this room was cancelled" can only mean "that attempt was cancelled" — the
   * timestamp is what separates a dead invite from the next call in the same room.
   */
  sentAtMs?: number;
};

export const TYPE_KEY = 'type';
/** Send this in `data.type` when using strict routing */
export const INCOMING_CALL_MESSAGE_TYPE = 'incoming_call';
/** Send this when a call is answered on another device or the caller hung up before answer */
export const CALL_CANCELLED_MESSAGE_TYPE = 'call_cancelled';
/** The background push handler passes a cancel on to the running app with this event. */
export const BACKGROUND_CALL_CANCELLED_EVENT = 'hopechat:bg_call_cancelled_v1';

function pickString(record: Record<string, string>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = record[k];
    if (typeof v === 'string' && v.trim().length > 0) return v.trim();
  }
  return undefined;
}

/** Firebase RemoteMessage.data flattened to strings */
export function normalizeFcmData(
  data: Record<string, unknown> | undefined | null,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!data || typeof data !== 'object') return out;
  for (const [k, v] of Object.entries(data)) {
    if (typeof v === 'string') out[k] = v;
    else if (v != null && (typeof v === 'number' || typeof v === 'boolean'))
      out[k] = String(v);
  }
  return out;
}

/** The caller gives up after this long, so an older invite is a dead one. */
const RING_WINDOW_MS = 60_000;

/**
 * `anyAge`: for a call the person can see ringing or has just answered. The age check compares the
 * phone's clock with the server's, so answering late, or on a phone whose clock is wrong, did nothing.
 */
export function parseIncomingCallPayload(
  data: Record<string, string> | undefined | null,
  opts: { anyAge?: boolean } = {},
): IncomingCallPayload | null {
  if (!data) return null;

  const typeNorm =
    pickString(
      data,
      TYPE_KEY,
      'messageType',
      'notification_type',
      'category',
    )?.toLowerCase() ?? '';
  const incomingFlag = pickString(
    data,
    'incoming',
    'isIncoming',
  )?.toLowerCase();
  const flagIncoming =
    incomingFlag === '1' || incomingFlag === 'true' || incomingFlag === 'yes';
  const hopechatCallFlag = pickString(
    data,
    'hopechat_call',
    'hopeChatCall',
    'incomingCall',
  )?.toLowerCase();
  const flagHopechatCall =
    hopechatCallFlag === '1' ||
    hopechatCallFlag === 'true' ||
    hopechatCallFlag === 'yes';
  const isCallIntent =
    typeNorm === INCOMING_CALL_MESSAGE_TYPE ||
    typeNorm === 'incoming_call' ||
    typeNorm === 'call' ||
    typeNorm === 'voip_incoming' ||
    typeNorm === 'call_incoming' ||
    typeNorm === 'hopechat_incoming_call' ||
    flagIncoming ||
    flagHopechatCall;

  const liveKitRoom = pickString(
    data,
    'liveKitRoom',
    'room',
    'live_kit_room',
    'livekit_room',
    'roomName',
    'livekitRoom',
  );

  // Only CALL-specific keys. The chain used to end in `name` and `title`, which
  // are generic and carried by other push types — a group name, a page name from
  // a chat push, anything the payload happened to include. That is how an
  // incoming call ended up announcing a page instead of the caller. If the call
  // push genuinely has no caller name, "Incoming call" is honest; a wrong name
  // is not.
  const displayName =
    pickString(data, 'displayName', 'callerName', 'caller') ?? 'Incoming call';

  if (!liveKitRoom || !isCallIntent) return null;

  const kindRaw =
    pickString(data, 'callKind', 'medium', 'call_mode')?.toLowerCase() ??
    '';

  let callKind: 'audio' | 'video';
  if (kindRaw.includes('video')) callKind = 'video';
  else if (
    kindRaw.includes('audio') ||
    kindRaw.includes('voice') ||
    kindRaw.includes('rtc')
  ) {
    callKind = 'audio';
  } else {
    callKind =
      pickString(data, 'callType')?.toLowerCase().includes('video') === true
        ? 'video'
        : 'audio';
  }

  const callerId = pickString(data, 'callerId', 'caller_id', 'from', 'senderId');

  const avatarUrl = pickString(
    data,
    'avatarUrl',
    'callerAvatar',
    'caller_avatar',
    'profileImage',
    'profile_image',
    'image',
    'photoUrl',
    'photo_url',
  );

  const conversationId = pickString(
    data,
    'conversationId',
    'chatId',
    'conversation_id',
    'chat_id',
  );

  // Reject stale call invites — prevents ghost IncomingCallScreen after call ends.
  // FCM can deliver messages minutes late on congested networks.
  const tsStr = pickString(data, 'ts', 'timestamp', 'sentAt');
  if (tsStr && !opts.anyAge) {
    const sentAt = Number(tsStr);
    if (Number.isFinite(sentAt) && Date.now() - sentAt > RING_WINDOW_MS) {
      // Silently drop — this FCM arrived too late.
      return null;
    }
  }

  // Group-call fields — backend sends isGroupCall: "true" + groupName/groupPhotoUrl
  // so the ring screen can show "{caller} started a call in {group}".
  const groupFlag = pickString(data, 'isGroupCall', 'is_group_call')?.toLowerCase();
  const groupName = pickString(data, 'groupName', 'group_name');
  // A group ring REQUIRES a group name, because IncomingCallScreen renders
  // `isGroupRing ? groupName : displayName` — a stale or truthy flag with no
  // name showed an empty title, and a leftover name from an unrelated payload
  // showed the wrong one. Treat it as a 1:1 call unless both agree.
  const isGroupCall =
    (groupFlag === '1' || groupFlag === 'true' || groupFlag === 'yes') &&
    !!groupName?.trim();
  const groupPhotoUrl = pickString(data, 'groupPhotoUrl', 'group_photo_url');

  const tsRaw = pickString(data, 'ts', 'sentAt', 'timestamp');
  const sentAtMs = tsRaw ? Number(tsRaw) : NaN;

  return {
    callKind,
    liveKitRoom,
    displayName,
    callerId,
    avatarUrl,
    conversationId,
    isGroupCall: isGroupCall || undefined,
    groupName,
    groupPhotoUrl,
    sentAtMs: Number.isFinite(sentAtMs) && sentAtMs > 0 ? sentAtMs : undefined,
  };
}

/** Server send-time of any call payload (invite or cancel), when present. */
export function callPayloadSentAtMs(
  data: Record<string, string> | undefined | null,
): number | undefined {
  if (!data) return undefined;
  const raw = pickString(data, 'ts', 'sentAt', 'timestamp');
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * A decline saved in the background is sent again when the app opens. The room is the same for every
 * call between two people, so once they have called again it would end that new call.
 */
export function isDeclineOutdated(
  declined: Record<string, string>,
  newer: ReadonlyArray<Record<string, string> | null | undefined>,
): boolean {
  const room = declined.liveKitRoom || declined.room;
  const at = callPayloadSentAtMs(declined) ?? 0;
  return newer.some(n => !!n && (n.liveKitRoom || n.room) === room && (callPayloadSentAtMs(n) ?? Infinity) > at);
}

/**
 * Names this running app in "I took the call" signals. Deliberately not the encryption device id:
 * that lives in the keychain, which a locked iPhone may refuse to open while it is ringing.
 */
export const RING_DEVICE_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export type CallHandledSignal = { outcome: 'answered' | 'declined'; byThisDevice: boolean };

/**
 * A `call_cancelled` that means "you took this call on another of your devices", or null for an
 * ordinary cancel or hangup. The phone that took the call gets its own signal back and must ignore it.
 */
export function readCallHandled(
  data: Record<string, string>,
  thisDeviceId: string = RING_DEVICE_ID,
): CallHandledSignal | null {
  const outcome = data.handledElsewhere;
  if (outcome !== 'answered' && outcome !== 'declined') return null;
  return { outcome, byThisDevice: !!data.handledByDevice && data.handledByDevice === thisDeviceId };
}

import notifee, {
  AndroidGroupAlertBehavior,
  AndroidImportance,
  AndroidStyle,
} from '@notifee/react-native';

import { decryptNotificationBody, fetchMissingGroupKey } from './decryptNotificationBody';
import { readableTimerText } from '../disappearing';
import { notificationPreviewText, placeLabel } from './notificationPreviewText';
import { forgetConversation, showAsConversation } from './conversationStyle';
import { shouldSilenceNotification } from './notificationShared';
import { getLockScreenPreviews, PRIVATE_PREVIEW_TEXT } from '../v2/notifPrefs';
import {
  canReplyFromNotification,
  currentSession,
  isPrivateNotification,
  privateNotificationBody,
  MARK_READ_ACTION_ID,
  MESSAGE_CATEGORY_ID,
  MUTE_ACTION_ID,
  REPLY_ACTION_ID,
  replyActionLabels,
} from './notificationReply';

export const MESSAGE_CHANNEL_ID = 'hopechat_messages_v2';
export const GROUP_CHANNEL_ID = 'hopechat_groups_v1';
/** Channels are immutable, so a new sound meant a new id. */
const OLD_MESSAGE_CHANNEL_ID = 'hopechat_messages_v1';
let oldChannelDeleted = false;
/** Muted chats: shown, but no sound / no heads-up. */
export const MUTED_CHANNEL_ID = 'hopechat_messages_muted_v1';
/** Small-icon tint, the same pink Hopenity uses (res/values/colors.xml notification_accent). */
const NOTIFICATION_ACCENT = '#FF4E8C';

/**
 * ONE group for every chat notification, plus a summary row — the WhatsApp
 * shade layout ("2 messages from 2 chats", expandable into one row per chat).
 *
 * Each chat previously had its OWN groupId, so Android never had a group to
 * summarise: notifications stacked as unrelated banners with no roll-up.
 */
const MESSAGE_GROUP_ID = 'hopechat_messages';
const SUMMARY_NOTIFICATION_ID = 'hopechat_messages_summary';

/** How many past lines a single chat's expanded notification keeps. */
const MAX_HISTORY = 6;

type HistoryLine = { text: string; timestamp: number; senderName: string; senderIcon?: string };

/**
 * Previous lines for this chat, read back off the notification already in the
 * shade. Android keeps our `data` payload, so the thread's history survives
 * without any storage of our own.
 */
async function readHistory(notificationId: string): Promise<HistoryLine[]> {
  try {
    const displayed = await notifee.getDisplayedNotifications();
    const existing = displayed.find(n => n.id === notificationId);
    const raw = (existing?.notification?.data as Record<string, string> | undefined)?.history;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryLine[]) : [];
  } catch {
    return [];
  }
}

/**
 * Roll-up row shown above the individual chats. Android requires a group
 * summary before it will collapse a group; without one each chat sits loose in
 * the shade.
 */
async function refreshSummary(): Promise<void> {
  try {
    const displayed = await notifee.getDisplayedNotifications();
    const chats = displayed.filter(
      n =>
        (n.notification?.android?.channelId === MESSAGE_CHANNEL_ID ||
          n.notification?.android?.channelId === GROUP_CHANNEL_ID) &&
        n.id !== SUMMARY_NOTIFICATION_ID,
    );
    if (chats.length === 0) {
      await notifee.cancelNotification(SUMMARY_NOTIFICATION_ID);
      return;
    }

    let messageCount = 0;
    for (const n of chats) {
      const raw = (n.notification?.data as Record<string, string> | undefined)?.history;
      try {
        const parsed = raw ? JSON.parse(raw) : null;
        messageCount += Array.isArray(parsed) ? parsed.length : 1;
      } catch {
        messageCount += 1;
      }
    }

    // A single chat needs no roll-up — WhatsApp shows the chat alone too.
    if (chats.length < 2) {
      await notifee.cancelNotification(SUMMARY_NOTIFICATION_ID);
      return;
    }

    await notifee.displayNotification({
      id: SUMMARY_NOTIFICATION_ID,
      title: 'HopeChat',
      body: `${messageCount} message${messageCount === 1 ? '' : 's'} from ${chats.length} chats`,
      android: {
        channelId: MESSAGE_CHANNEL_ID,
        smallIcon: 'ic_stat_notification',
        color: NOTIFICATION_ACCENT,
        groupId: MESSAGE_GROUP_ID,
        groupSummary: true,
        // Only the chat's own row sounds, not the roll-up after it.
        groupAlertBehavior: AndroidGroupAlertBehavior?.CHILDREN,
        pressAction: { id: 'default', launchActivity: 'default' },
      },
    });
  } catch {
    /* the individual notifications are what matter — a missing summary is cosmetic */
  }
}

/**
 * FCM data.type values that are allowed to produce a push notification.
 * Calls are handled separately via the call-notification path.
 * FRIEND_REQUEST / FRIEND_REQUEST_ACCEPTED belong to Hopenity — only Hopenity
 * shows those banners. Every other social type (POST_LIKE, COMMENT, etc.) is
 * silently dropped here too.
 */
export const ALLOWED_PUSH_TYPES = new Set(['MESSAGE', 'DONATION_REQUEST', 'OFFICIAL_UPDATE']);

export async function ensureMessagesChannel(): Promise<void> {
  if (!oldChannelDeleted) {
    try {
      await notifee.deleteChannel(OLD_MESSAGE_CHANNEL_ID);
      oldChannelDeleted = true;
    } catch {
      /* try again next time */
    }
  }
  await notifee.createChannel({
    id: MESSAGE_CHANNEL_ID,
    name: 'Messages & Requests',
    importance: AndroidImportance.HIGH,
    sound: 'hc_message',
    vibration: true,
    lights: true,
    lightColor: NOTIFICATION_ACCENT,
  });
  await notifee.createChannel({
    id: GROUP_CHANNEL_ID,
    name: 'Group messages',
    importance: AndroidImportance.HIGH,
    sound: 'hc_group',
    vibration: true,
    lights: true,
    lightColor: NOTIFICATION_ACCENT,
  });
  await notifee.createChannel({
    id: MUTED_CHANNEL_ID,
    name: 'Muted chats',
    importance: AndroidImportance.LOW,
    vibration: false,
  });
}

function pick(data: Record<string, string>, ...keys: string[]): string {
  for (const k of keys) {
    const v = data[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

const WIRE_ENVELOPE = /^HCG?[12]:/;

/**
 * Banner text when the device could not decrypt (same rule as the iOS
 * extension): an encrypted message shows a generic "New message", never
 * whatever the server put in the payload, and never an envelope. Only a chat
 * that was never encrypted shows the server's preview.
 */
export function serverPreviewText(data: Record<string, string>): string {
  const server = pick(data, 'message_preview', 'body', 'message', 'content');
  const encrypted = pick(data, 'cipher').length > 0 || WIRE_ENVELOPE.test(server);
  if (encrypted) return PRIVATE_PREVIEW_TEXT;
  return server || 'You have a new message';
}

/** The page this message was addressed to, when the recipient manages one. */
export function notificationTargetPage(data: Record<string, string>): {
  id: string;
  name: string;
} | null {
  const id = pick(data, 'target_page_id', 'targetPageId');
  if (!id) return null;
  return { id, name: pick(data, 'target_page_name', 'targetPageName') };
}

/** The chat this notification belongs to, if the payload names one. */
export function notificationChatId(data: Record<string, string>): string {
  return pick(data, 'chatId', 'chat_id', 'conversationId');
}

/** What a locked or hidden chat's notification may keep: enough to open the chat, nothing to read. */
const ROUTING_KEYS = [
  'type', 'chatId', 'chat_id', 'conversationId', 'chat_scope', 'chatScope', 'is_group', 'isGroup',
  'sender_user_id', 'senderUserId', 'senderId', 'sender_id', 'target_page_id', 'targetPageId', 'pageId', 'redacted',
];

function routingData(data: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ROUTING_KEYS) if (typeof data[k] === 'string') out[k] = data[k]!;
  if (pick(data, 'group_name', 'groupName')) out.is_group = 'true';
  return out;
}

/** "HopeChat" / "New message": no sender, photo, group name, text or actions. */
async function displayPrivateNotification(data: Record<string, string>): Promise<void> {
  const chatId = notificationChatId(data);
  if (chatId) await forgetConversation(chatId);
  let mutedIds: string[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    mutedIds = require('../chatPrefs').getMutedConversationIds() as string[];
  } catch { /* treat as not muted */ }
  const silent = shouldSilenceNotification('MESSAGE', chatId, mutedIds);
  await ensureMessagesChannel();
  await notifee.displayNotification({
    id: chatId ? `msg_${chatId}` : `msg_${Date.now()}`,
    title: 'HopeChat',
    body: privateNotificationBody(),
    data: routingData(data),
    android: {
      channelId: silent ? MUTED_CHANNEL_ID : MESSAGE_CHANNEL_ID,
      importance: silent ? AndroidImportance.LOW : AndroidImportance.HIGH,
      smallIcon: 'ic_stat_notification',
      color: NOTIFICATION_ACCENT,
      groupId: MESSAGE_GROUP_ID,
      pressAction: { id: 'default', launchActivity: 'default' },
    },
    ios: {
      ...(silent ? { interruptionLevel: 'passive' as const } : {}),
      threadId: chatId ? `chat_${chatId}` : undefined,
    },
  });
  await refreshSummary().catch(() => undefined);
}

/** A public announcement from the official HopeChat account. The server already left out people who muted it. */
async function displayOfficialNotification(data: Record<string, string>): Promise<void> {
  await ensureMessagesChannel();
  await notifee.displayNotification({
    id: `msg_${notificationChatId(data)}`,
    title: pick(data, 'title') || 'HopeChat',
    body: pick(data, 'body'),
    data,
    android: {
      channelId: MESSAGE_CHANNEL_ID,
      importance: AndroidImportance.HIGH,
      smallIcon: 'ic_stat_notification',
      color: NOTIFICATION_ACCENT,
      groupId: MESSAGE_GROUP_ID,
      pressAction: { id: 'default', launchActivity: 'default' },
    },
  });
  await refreshSummary().catch(() => undefined);
}

/**
 * Messenger-style chat banner: the sender's Hopenity name as the title, their
 * profile photo as the avatar, and the start of the message as the body.
 * Messages from the same chat stack into one conversation thread.
 */
export async function displayMessagingNotification(
  data: Record<string, string>,
): Promise<void> {
  const type = (data.type ?? '').toUpperCase();
  if (!ALLOWED_PUSH_TYPES.has(type)) return;
  if (type === 'OFFICIAL_UPDATE') return displayOfficialNotification(data);
  if (isPrivateNotification(data)) return displayPrivateNotification(data);

  const senderName = pick(
    data,
    'sender_name',
    'senderName',
    'name',
    'displayName',
    'callerName',
  );
  const senderAvatarUrl = pick(
    data,
    'sender_image',
    'senderImage',
    'avatarUrl',
    'avatar',
    'image',
    'profile_image',
  );
  const chatId = notificationChatId(data);

  /**
   * Group messages belong to the GROUP: the banner is titled by the group and
   * shows the group photo, with the sender named on the message line itself —
   * the same shape Messenger and WhatsApp use. Titling it by the sender left no
   * way to tell which group a message came from.
   */
  const groupName = pick(data, 'group_name', 'groupName');
  // `isGroupCall` is deliberately NOT accepted here — that key belongs to call
  // payloads. A named group is treated as a group even if the flag is missing,
  // so an older server build still gets the group layout.
  const isGroup =
    pick(data, 'is_group', 'isGroup') === 'true' || groupName.length > 0;
  const groupPhoto = pick(data, 'group_photo', 'groupPhoto', 'groupPhotoUrl');

  /**
   * Notifee downloads `largeIcon` from a remote URL, but a missing/failed URL
   * leaves an empty circle. The launcher icon is a guaranteed local fallback so
   * every banner shows SOMETHING recognisable.
   */
  const DEFAULT_LARGE_ICON = 'ic_launcher_round';
  const avatarUrl = isGroup
    ? groupPhoto || senderAvatarUrl
    : senderAvatarUrl;
  const largeIcon = avatarUrl || DEFAULT_LARGE_ICON;

  const isDonationRequest = type === 'DONATION_REQUEST';
  // A message sent TO one of this user's pages is labelled with the page, so an
  // operator running several pages can tell which inbox it belongs to without
  // opening it — and so it does not read as a personal DM.
  const targetPage = notificationTargetPage(data);
  const baseTitle = isDonationRequest
    ? senderName || 'Donation Request'
    : senderName || 'New message';
  const title = isGroup
    ? groupName || 'Group message'
    : targetPage?.name && !isDonationRequest
      ? `${baseTitle} → ${targetPage.name}`
      : baseTitle;
  // Prefer text the DEVICE decrypted. The server can only ever send
  // "🔒 New message" for an encrypted chat, so without this the banner is
  // permanently useless — while WhatsApp/Telegram show the real message by
  // decrypting locally, which is exactly what this does.
  // Nothing is decrypted while previews are off.
  const previews = isDonationRequest || getLockScreenPreviews();
  if (previews && !isDonationRequest) await fetchMissingGroupKey(data, currentSession()?.token ?? '');
  const decryptedRaw =
    isDonationRequest || !previews ? null : decryptNotificationBody(data);
  const decrypted = decryptedRaw ? readableTimerText(decryptedRaw) : decryptedRaw;

  const rawMessageText = isDonationRequest
    ? pick(data, 'text', 'body', 'message', 'content') ||
      'Someone is interested in your request.'
    : decrypted || serverPreviewText(data);
  // Media links, locations, polls and shares get a label, never the wire text.
  const visibleText = notificationPreviewText(rawMessageText);
  // Previews turned off (Settings > Notifications): a glance at the lock screen
  // shows "New message" instead of the words.
  const messageText = previews ? visibleText : PRIVATE_PREVIEW_TEXT;
  // Android draws no picture inside the text, so a location shows the app's pin as the notification's icon.
  const smallIcon = previews && placeLabel(rawMessageText) ? 'ic_stat_location' : 'ic_stat_notification';

  /**
   * Collapsed row text. Android shows only title + body when the notification is
   * not expanded, so in a group the sender has to be in the body — otherwise the
   * row reads as if the GROUP said it. (Expanded, MessagingStyle names the
   * sender per line, so the prefix is only for the collapsed view.)
   */
  const body =
    isGroup && senderName ? `${senderName}: ${messageText}` : messageText;

  /**
   * When the message was sent.
   *
   * Android shows no time in the notification header unless BOTH `timestamp`
   * and `showTimestamp` are set — notifee's own docs: "If no timestamp is set,
   * this field has no effect." Neither was set, which is why every other app in
   * the shade showed a time and HopeChat showed none.
   *
   * Prefer the server's send time so a push that arrives late (device offline,
   * doze) is stamped when it was SENT rather than when it landed; fall back to
   * now when the payload carries no time.
   */
  const sentAtRaw = Number(
    pick(data, 'sentAt', 'sent_at', 'createdAt', 'created_at') || 0,
  );
  const sentAt =
    Number.isFinite(sentAtRaw) && sentAtRaw > 0 ? sentAtRaw : Date.now();

  const notificationId = chatId ? `msg_${chatId}` : `msg_${Date.now()}`;

  // Append to whatever this chat already shows, so an expanded notification
  // reads as a conversation instead of replacing the previous line.
  const previous = isDonationRequest ? [] : await readHistory(notificationId);
  const history: HistoryLine[] = [
    ...previous,
    {
      text: messageText,
      timestamp: sentAt,
      senderName: isGroup ? senderName || 'Someone' : title,
      senderIcon: (isGroup ? senderAvatarUrl : avatarUrl) || undefined,
    },
  ].slice(-MAX_HISTORY);

  // Reply (RemoteInput), Mark as read and Mute, like WhatsApp. Not for donation
  // requests, the official account, or a locked/hidden chat.
  const replyable = !isDonationRequest && canReplyFromNotification(data);
  const labels = replyActionLabels();
  const androidActions = replyable
    ? [
        {
          title: labels.reply,
          pressAction: { id: REPLY_ACTION_ID },
          input: { allowFreeFormInput: true, placeholder: labels.placeholder },
        },
        { title: labels.markRead, pressAction: { id: MARK_READ_ACTION_ID } },
        { title: labels.mute, pressAction: { id: MUTE_ACTION_ID } },
      ]
    : undefined;

  // Muted chat: still listed in the shade, but silent and never a heads-up.
  // Lazy: chatPrefs needs MMKV, which a headless/background start may not have yet.
  let mutedIds: string[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    mutedIds = require('../chatPrefs').getMutedConversationIds() as string[];
  } catch { /* treat as not muted */ }
  const silent = shouldSilenceNotification(type, chatId, mutedIds);
  const channelId = silent
    ? MUTED_CHANNEL_ID
    : isGroup
      ? GROUP_CHANNEL_ID
      : MESSAGE_CHANNEL_ID;
  const importance = silent ? AndroidImportance.LOW : AndroidImportance.HIGH;

  await ensureMessagesChannel();
  try {
    await notifee.displayNotification({
      // One notification per chat, so a burst of messages updates the same banner
      // instead of stacking a dozen of them.
      id: notificationId,
      title,
      body,
      data: { ...data, history: JSON.stringify(history) },
      android: {
        channelId,
        importance,
        timestamp: sentAt,
        showTimestamp: true,
        // Round avatar next to the message, like Messenger.
        // Without an explicit smallIcon Android falls back to the launcher icon and
        // flattens it to a silhouette — the empty ring beside HopeChat messages.
        smallIcon,
        color: NOTIFICATION_ACCENT,
        largeIcon,
        circularLargeIcon: true,
        // MESSAGING style renders it as a conversation with the sender.
        style: isDonationRequest
          ? undefined
          : {
              type: AndroidStyle.MESSAGING,
              // In Notifee's MessagingStyle the TOP-LEVEL person is the device
              // user, and the sender of each message goes on messages[].person.
              // These were the wrong way round: the sender was set as "self" and
              // the message itself had no person, so Android rendered it as sent
              // BY you — which is why the avatar circle came up empty while
              // WhatsApp/Messenger/Discord showed the photo.
              person: { name: 'You' },
              group: isGroup,
              // Omit the key entirely for a 1:1 chat rather than setting it to
              // `undefined` — the old bridge dropped `undefined` values during
              // JSON serialization, but Bridgeless/JSI marshals them through as
              // a real (non-string) value, which notifee's native MessagingStyle
              // validator rejects with "'title' expected a string value",
              // silently killing the whole notification.
              ...(isGroup && groupName ? { title: groupName } : {}),
              messages: history.map(line => ({
                text: line.text,
                timestamp: line.timestamp,
                person: {
                  // The person on a message is always the SENDER — in a group the
                  // title is the group, so using it here would attribute every
                  // message to the group itself.
                  name: line.senderName,
                  icon: line.senderIcon,
                },
              })),
            },
        groupId: MESSAGE_GROUP_ID,
        pressAction: { id: 'default', launchActivity: 'default' },
        ...(androidActions ? { actions: androidActions } : {}),
      },
      ios: {
        ...(replyable ? { categoryId: MESSAGE_CATEGORY_ID } : {}),
        // No `sound` is set, so a muted chat is silent; passive also keeps the
        // screen dark.
        ...(silent ? { interruptionLevel: 'passive' as const } : {}),
        attachments: avatarUrl ? [{ url: avatarUrl }] : undefined,
        threadId: chatId ? `chat_${chatId}` : undefined,
        // iOS rolls its own summary up from the thread id.
        summaryArgument: isGroup ? groupName || senderName : senderName,
      },
    });
    if (!isDonationRequest) await showAsConversation(notificationId, chatId, title);
  } catch (e) {
    // The rich call above can throw on things that have nothing to do with
    // whether the user should be notified: a largeIcon URL notifee's native
    // layer fails to download, a malformed cached `history` blob from a past
    // session, a native notifee error on a specific OEM build. Any of those
    // used to mean NO notification at all — indistinguishable from "push
    // notifications don't work" while the message itself was delivered fine.
    // Retry with the smallest possible payload (no icon, no history, no
    // MessagingStyle) so the user still sees SOMETHING instead of nothing.
    console.error('[HopeChat] Rich message notification failed, retrying minimal:', e);
    try {
      await notifee.displayNotification({
        id: notificationId,
        title,
        body,
        data: { ...data },
        android: {
          channelId,
          importance,
          smallIcon: 'ic_stat_notification',
        color: NOTIFICATION_ACCENT,
          groupId: MESSAGE_GROUP_ID,
          pressAction: { id: 'default', launchActivity: 'default' },
        },
      });
    } catch (e2) {
      console.error('[HopeChat] Minimal fallback notification also failed:', e2);
    }
  }

  await refreshSummary().catch(() => undefined);
}

/**
 * Drop a chat's notification (and refresh the roll-up) — called when the user
 * opens that conversation, so the shade matches what they have actually read.
 */
export async function clearChatNotification(chatId: string): Promise<void> {
  if (!chatId) return;
  try {
    await notifee.cancelNotification(`msg_${chatId}`);
    await refreshSummary();
  } catch {
    /* best-effort */
  }
}

/**
 * A reply from the notification failed: say so in the same notification, so
 * the user is not left believing it went (Android also needs the notification
 * re-posted to stop the reply spinner).
 */
export async function showReplyFailure(
  data: Record<string, string>,
  message: string,
): Promise<void> {
  const chatId = notificationChatId(data);
  if (!chatId) return;
  try {
    await ensureMessagesChannel();
    await notifee.displayNotification({
      id: `msg_${chatId}`,
      title: (!isPrivateNotification(data) && pick(data, 'group_name', 'groupName', 'sender_name', 'senderName')) || 'HopeChat',
      body: message,
      data: isPrivateNotification(data) ? routingData(data) : { ...data, history: '' },
      android: {
        channelId:
          pick(data, 'is_group', 'isGroup') === 'true' || pick(data, 'group_name', 'groupName')
            ? GROUP_CHANNEL_ID
            : MESSAGE_CHANNEL_ID,
        smallIcon: 'ic_stat_notification',
        color: NOTIFICATION_ACCENT,
        groupId: MESSAGE_GROUP_ID,
        onlyAlertOnce: true,
        pressAction: { id: 'default', launchActivity: 'default' },
      },
      ios: { threadId: `chat_${chatId}` },
    });
  } catch {
    /* best-effort */
  }
}

/** iOS: register the category that carries Reply / Mark as read / Mute. */
export async function registerMessageNotificationCategory(): Promise<void> {
  try {
    const labels = replyActionLabels();
    await notifee.setNotificationCategories([
      {
        id: MESSAGE_CATEGORY_ID,
        actions: [
          {
            id: REPLY_ACTION_ID,
            title: labels.reply,
            input: { placeholderText: labels.placeholder, buttonText: labels.reply },
          },
          { id: MARK_READ_ACTION_ID, title: labels.markRead },
          { id: MUTE_ACTION_ID, title: labels.mute },
        ],
      },
    ]);
  } catch {
    /* Android ignores categories; iOS then just shows no actions */
  }
}

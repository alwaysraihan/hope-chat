/**
 * Reply, Mark as read and Mute, straight from a message notification.
 *
 * Runs wherever the notification action lands: the foreground app, or (on
 * Android) a headless JS task when the app was in the background or killed.
 * Nothing here needs React: the session comes from the store or the persisted
 * Hopenity login, and the text is sealed by `sealTextForChat`, the same code
 * the chat screen uses, so a reply is encrypted exactly like an in-app send.
 *
 * Safety rules:
 *  - v1 and v2 chat ids collide. A DM whose generation cannot be told (no
 *    `chat_scope` in the push, no cached chat row) is NOT sent: sending to the
 *    wrong id space could reach a different chat. The user is asked to open
 *    the app instead.
 *  - A DM is never sent unencrypted for want of a peer id.
 *  - Locked or hidden chats get no actions at all (see `canReplyFromNotification`).
 */
import { DeviceEventEmitter } from 'react-native';

import { store } from '../../redux/store';
import { setHopenitySession } from '../../redux/features/auth/authSlice';
import { readPersistedHopenityUser } from '../hopenitySharedAuth';
import { normalizeHopenityPersistedBlob } from '../hopenitySessionNormalize';
import { getAppLanguage, isAutoLoginAcked, setMutedConversation } from '../chatPrefs';
import { patchConversationMute } from '../userSettingsService';
import { readChatDirectoryCache } from '../offlineCache';
import { markHopenityChatRead, sendHopenityChatMessageResult } from '../chatService';
import { sealTextForChat } from '../e2ee/sealForChat';
import { cachePlaintext } from '../e2ee/sessionStore';
import { isChatHidden, isChatLocked } from '../v2/chatLock';

export const REPLY_ACTION_ID = 'hc_reply';
export const MARK_READ_ACTION_ID = 'hc_read';
export const MUTE_ACTION_ID = 'hc_mute';
/** iOS notification category carrying the Reply / Mark as read / Mute actions. */
export const MESSAGE_CATEGORY_ID = 'hc_message';

/** Same event name ChatsContext listens on; kept literal to avoid importing React context here. */
const RELOAD_CHAT_LIST_EVENT = 'hopechat:reload_chat_list';
const CHAT_READ_LOCALLY_EVENT = 'hopechat:chat_read_locally';

function pick(data: Record<string, string>, ...keys: string[]): string {
  for (const k of keys) {
    const v = data[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

export type ReplyTarget = {
  chatId: string;
  isGroup: boolean;
  /** v2 endpoints (groups and v2-native DMs). */
  useV2: boolean;
  peerUserId: string | null;
  /** Reply as this page when the message was addressed to one of the user's pages. */
  pageId: string | null;
};

type DirectoryRow = { id: string; isGroup?: boolean; isV1Chat?: boolean; peerUserId?: string | null };

/**
 * Work out where a reply goes. Pure, so it can be tested; `directory` is the
 * cached chat list (may be null in a cold headless start).
 */
export function resolveReplyTarget(
  data: Record<string, string>,
  directory: DirectoryRow[] | null,
): ReplyTarget | null {
  if ((data.type ?? '').toUpperCase() !== 'MESSAGE') return null;
  const chatId = pick(data, 'chatId', 'chat_id', 'conversationId');
  if (!chatId || chatId === 'hopechat-official') return null;
  const groupName = pick(data, 'group_name', 'groupName');
  const isGroup = pick(data, 'is_group', 'isGroup') === 'true' || groupName.length > 0;
  const pageId = pick(data, 'target_page_id', 'targetPageId') || null;
  if (isGroup) return { chatId, isGroup: true, useV2: true, peerUserId: null, pageId };

  const peerUserId = pick(data, 'sender_user_id', 'senderUserId', 'senderId', 'sender_id') || null;
  if (!peerUserId) return null;

  const scope = pick(data, 'chat_scope', 'chatScope').toLowerCase();
  if (scope === 'v1' || scope === 'v2') {
    return { chatId, isGroup: false, useV2: scope === 'v2', peerUserId, pageId };
  }
  // Older server: decide from the cached chat list. A row must match the id AND
  // the sender, so a colliding id from the other generation cannot be picked.
  const rows = (directory ?? []).filter(
    r => String(r.id) === chatId && !r.isGroup && (!r.peerUserId || String(r.peerUserId) === peerUserId),
  );
  const exact = rows.filter(r => r.peerUserId && String(r.peerUserId) === peerUserId);
  const candidates = exact.length > 0 ? exact : rows;
  const kinds = new Set(candidates.map(r => !!r.isV1Chat));
  if (kinds.size !== 1) return null; // unknown or ambiguous: do not guess
  return { chatId, isGroup: false, useV2: !candidates[0]!.isV1Chat, peerUserId, pageId };
}

/** The lock key a push is about. Without a scope and not a group, the id alone: both systems. */
export function notificationLockKey(data: Record<string, string>): string {
  const chatId = pick(data, 'chatId', 'chat_id', 'conversationId');
  const isGroup = pick(data, 'is_group', 'isGroup') === 'true' || pick(data, 'group_name', 'groupName').length > 0;
  const scope = isGroup ? 'v2' : pick(data, 'chat_scope', 'chatScope').toLowerCase();
  return chatId && (scope === 'v1' || scope === 'v2') ? `${scope}:${chatId}` : chatId;
}

/**
 * A message push that must show no sender and no text: the chat is locked or
 * hidden here, or the server redacted it because it is on another device.
 * If the lock state cannot be read, stay private.
 */
export function isPrivateNotification(data: Record<string, string>): boolean {
  if ((data.type ?? '').toUpperCase() !== 'MESSAGE') return false;
  if (pick(data, 'redacted').toLowerCase() === 'true') return true;
  const key = notificationLockKey(data);
  if (!key) return false;
  try {
    return isChatLocked(key) || isChatHidden(key);
  } catch {
    return true;
  }
}

export function privateNotificationBody(): string {
  let bn = false;
  try {
    bn = getAppLanguage() === 'bn';
  } catch {
    bn = false;
  }
  return bn ? 'নতুন মেসেজ' : 'New message';
}

/** Whether a notification for this payload may offer Reply / Mark as read. */
export function canReplyFromNotification(data: Record<string, string>): boolean {
  if ((data.type ?? '').toUpperCase() !== 'MESSAGE') return false;
  const chatId = pick(data, 'chatId', 'chat_id', 'conversationId');
  if (!chatId || chatId === 'hopechat-official') return false;
  // A locked or hidden chat must not be answerable from the lock screen.
  return !isPrivateNotification(data);
}

type Session = { token: string; userId: string };

/** The signed-in session, loading the persisted login in a cold headless start. */
export function currentSession(): Session | null {
  let state = store.getState().auth;
  if (!state.token && isAutoLoginAcked()) {
    try {
      const blob = normalizeHopenityPersistedBlob(readPersistedHopenityUser());
      if (blob?.token) {
        store.dispatch(setHopenitySession({ blob }));
        state = store.getState().auth;
      }
    } catch {
      /* stays signed out */
    }
  }
  const token = state.token;
  const userId = String(state.profile?.userId ?? '').trim();
  if (!token || !userId || userId === 'me') return null;
  return { token, userId };
}

export type ReplyOutcome =
  | { ok: true }
  | { ok: false; reason: 'signed_out' | 'unknown_chat' | 'empty' | 'seal' | 'refused' | 'network'; message?: string };

export async function sendNotificationReply(
  data: Record<string, string>,
  text: string,
  opts?: { clientId?: string },
): Promise<ReplyOutcome> {
  const plain = String(text ?? '').trim();
  if (!plain) return { ok: false, reason: 'empty' };
  if (!canReplyFromNotification(data)) return { ok: false, reason: 'unknown_chat' };
  const session = currentSession();
  if (!session) return { ok: false, reason: 'signed_out' };
  let directory: DirectoryRow[] | null = null;
  try {
    directory = readChatDirectoryCache(session.userId) as DirectoryRow[] | null;
  } catch {
    directory = null;
  }
  const target = resolveReplyTarget(data, directory);
  if (!target) return { ok: false, reason: 'unknown_chat' };

  // A stable id from the caller (the iOS queue) makes a retry idempotent on
  // the server: the same reply can never be stored twice.
  const clientId = opts?.clientId || `nr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let wire: string | null;
  try {
    wire = await sealTextForChat({
      token: session.token,
      chatId: target.chatId,
      isGroup: target.isGroup,
      localUserId: session.userId,
      peerUserId: target.peerUserId,
      plain,
      ownId: clientId,
    });
  } catch {
    wire = null;
  }
  if (wire == null) return { ok: false, reason: 'seal' };

  try {
    const { message, refusal } = await sendHopenityChatMessageResult(
      target.chatId,
      wire,
      session.token,
      target.pageId,
      target.useV2,
      null,
      null,
      clientId,
    );
    if (!message) {
      return refusal
        ? { ok: false, reason: 'refused', message: refusal.message }
        : { ok: false, reason: 'network' };
    }
    if (message.id != null && wire !== plain) cachePlaintext(String(message.id), plain, { chat: String(target.chatId) });
  } catch {
    return { ok: false, reason: 'network' };
  }

  // Replying means the user has read the chat (WhatsApp, Messenger).
  await markNotificationChatRead(data, target, session).catch(() => undefined);
  DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
  return { ok: true };
}

export async function markNotificationChatRead(
  data: Record<string, string>,
  known?: ReplyTarget,
  knownSession?: Session,
): Promise<boolean> {
  const session = knownSession ?? currentSession();
  if (!session) return false;
  let target = known ?? null;
  if (!target) {
    let directory: DirectoryRow[] | null = null;
    try {
      directory = readChatDirectoryCache(session.userId) as DirectoryRow[] | null;
    } catch {
      directory = null;
    }
    target = resolveReplyTarget(data, directory);
  }
  if (!target) return false;
  const ok = await markHopenityChatRead(target.chatId, session.token, target.isGroup, target.useV2).catch(
    () => false,
  );
  if (ok) DeviceEventEmitter.emit(CHAT_READ_LOCALLY_EVENT, target.chatId);
  return ok;
}

/**
 * Mute the chat behind a notification, until unmuted (the only duration the
 * chat settings and the server offer). The phone's own list is written first,
 * so banners go quiet even if the server cannot be reached. Returns false only
 * when the server should have been told and was not.
 */
export async function muteNotificationChat(data: Record<string, string>): Promise<boolean> {
  const chatId = pick(data, 'chatId', 'chat_id', 'conversationId');
  if (!chatId) return true;
  setMutedConversation(chatId, true);
  DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
  const session = currentSession();
  if (!session) return false;
  let directory: DirectoryRow[] | null = null;
  try {
    directory = readChatDirectoryCache(session.userId) as DirectoryRow[] | null;
  } catch {
    directory = null;
  }
  const target = resolveReplyTarget(data, directory);
  // Unknown generation: do not guess, a v1 and a v2 chat can share this id.
  if (!target) return true;
  return patchConversationMute(target.chatId, true, session.token, target.useV2).catch(() => false);
}

/** Text for a failed reply, shown back in the notification. */
export function replyFailureText(outcome: ReplyOutcome): string {
  if (outcome.ok) return '';
  switch (outcome.reason) {
    case 'signed_out':
      return 'Not sent. Open HopeChat and sign in to reply.';
    case 'unknown_chat':
      return 'Not sent. Open the chat in HopeChat to reply.';
    case 'refused':
      return outcome.message ? `Not sent: ${outcome.message}` : "Not sent. You can't reply in this chat.";
    case 'seal':
      return "Not sent. Couldn't encrypt the reply. Open the chat to try again.";
    default:
      return 'Not sent. Check your connection and open the chat to try again.';
  }
}

export function replyActionLabels(): { reply: string; markRead: string; mute: string; placeholder: string } {
  let bn = false;
  try {
    bn = getAppLanguage() === 'bn';
  } catch {
    bn = false;
  }
  return bn
    ? { reply: 'উত্তর দিন', markRead: 'পড়া হয়েছে', mute: 'মিউট করুন', placeholder: 'মেসেজ লিখুন…' }
    : { reply: 'Reply', markRead: 'Mark as read', mute: 'Mute', placeholder: 'Message…' };
}

/**
 * One handler for a notification action, from any JS context (foreground
 * listener, Android headless task, iOS launch). Returns true if it was ours.
 */
export async function handleMessageNotificationAction(
  actionId: string | undefined,
  data: Record<string, string> | undefined,
  input: string | undefined,
): Promise<boolean> {
  const ours = actionId === REPLY_ACTION_ID || actionId === MARK_READ_ACTION_ID || actionId === MUTE_ACTION_ID;
  if (!data || !ours) return false;
  // Lazy: messageNotification imports this module.
  const { clearChatNotification, showReplyFailure } = require('./messageNotification') as typeof import('./messageNotification');
  const chatId = String(data.chatId ?? data.chat_id ?? data.conversationId ?? '');
  if (actionId === MARK_READ_ACTION_ID) {
    await markNotificationChatRead(data).catch(() => false);
    await clearChatNotification(chatId);
    return true;
  }
  if (actionId === MUTE_ACTION_ID) {
    await muteNotificationChat(data).catch(() => false);
    await clearChatNotification(chatId);
    return true;
  }
  const outcome = await sendNotificationReply(data, input ?? '');
  if (outcome.ok) {
    await clearChatNotification(chatId);
  } else if (outcome.reason !== 'empty') {
    await showReplyFailure(data, replyFailureText(outcome));
  } else {
    await clearChatNotification(chatId);
  }
  return true;
}

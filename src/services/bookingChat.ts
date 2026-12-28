/**
 * A booking or Hope Wish has its own chat, next to the ordinary one-to-one chat of the same two people.
 * The server makes it (`chatThreadId`). There is deliberately no fallback to the ordinary chat: a booking that
 * cannot open its own chat says so instead of mixing with it.
 */
import { API_BASE_URL } from '../config/env';
import type { ConversationSummary } from '../context/ChatsContext';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { normalizeChatUserId } from '../utils/chatUserId';
import type { CallBooking } from './premiumCallService';

/** Over: its chat is history that can be read, not written in. */
export const isBookingOver = (status?: string | null): boolean =>
  status === 'COMPLETED' || status === 'CANCELLED' || status === 'NO_SHOW' || status === 'CLOSED';

/**
 * The ordinary one-to-one chat with someone. Never the chat of a booking with them, and never the chat of a page
 * they run: that row carries their user id too, but it is the page's, and nobody can be called there.
 */
export function ordinaryChatWith(conversations: ConversationSummary[], userId: string | null | undefined): ConversationSummary | undefined {
  const want = normalizeChatUserId(userId);
  if (!want) return undefined;
  return conversations.find(c => !c.isGroup && !c.bookingId && !c.peerPageId && c.peerUserId != null && normalizeChatUserId(c.peerUserId) === want);
}

/**
 * Whether the list row with this number is a different chat than the one that was opened. The two chat systems number
 * their chats separately, so a chat with a person can share its number with a page's chat or a group.
 */
export function isAnotherChat(
  row: Pick<ConversationSummary, 'isGroup' | 'peerUserId' | 'peerPageId' | 'isV1Chat' | 'needsAcceptance'>,
  opened: Pick<ConversationSummary, 'isGroup' | 'peerUserId' | 'peerPageId' | 'isV1Chat' | 'needsAcceptance'>,
): boolean {
  if (opened.needsAcceptance && !!row.isV1Chat !== !!opened.isV1Chat) return true;
  if (!!row.isGroup !== !!opened.isGroup) return true;
  if (opened.isGroup) return false;
  const a = normalizeChatUserId(row.peerUserId);
  const b = normalizeChatUserId(opened.peerUserId);
  return !!a && !!b && a !== b;
}

/** The chat id of a booking, made on first use. Null when it could not be opened. */
export async function bookingChatId(booking: Pick<CallBooking, 'id' | 'chatThreadId'>, token: string): Promise<string | null> {
  if (booking.chatThreadId) return String(booking.chatThreadId);
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/premium-calls/bookings/${booking.id}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.replace(/^Bearer\s+/i, '').trim()}` },
    });
    if (!res.ok) return null;
    const id = (await res.json())?.responseObject?.chatId;
    return id != null ? String(id) : null;
  } catch {
    return null;
  }
}

/** Everything the Inbox screen needs to open a booking's chat, before its row is in the chat list. */
export async function bookingChatParams(
  booking: CallBooking,
  role: 'caller' | 'callee',
  token: string,
  known?: { name?: string; avatarUrl?: string | null } | null,
): Promise<RootStackNavigatorParamList['Inbox'] | null> {
  const conversationId = await bookingChatId(booking, token);
  if (!conversationId) return null;
  const person = role === 'caller' ? booking.callee : booking.caller;
  const name = person?.name ?? known?.name ?? '';
  const avatarUrl = person?.avatarUrl ?? known?.avatarUrl ?? null;
  return {
    conversationId,
    displayName: name,
    avatarUrl,
    messagingEnabled: booking.messagingEnabled,
    isGroupBooking: booking.callType === 'group',
    seedConversation: {
      id: conversationId,
      name,
      avatarUrl,
      peerUserId: role === 'caller' ? booking.calleeId : booking.callerId,
      isV1Chat: true,
      bookingId: booking.id,
      bookingKind: booking.isHopeWish ? 'wish' : 'call',
      bookingOver: isBookingOver(booking.status),
      preview: '',
      time: '',
      unreadCount: 0,
      messages: [],
    },
  };
}

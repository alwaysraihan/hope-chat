import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { callSocket } from '../services/callSocket';
import { applyDelivered, applyRead, groupSeenByMessage, isSameUser, latestSeenOwnId } from '../utils/receipts';
import { normalizeChatUserId } from '../utils/chatUserId';
import type { ExtendedMessage } from '../components/types/chat';

type Options = {
  conversationId: string | undefined;
  me: string;
  /** DM peer. Also tells a v1 chat apart from a v2 thread that has the same numeric id. */
  peerUserId: string | null | undefined;
  isGroup: boolean;
  messages: ExtendedMessage[];
  setMessages: Dispatch<SetStateAction<ExtendedMessage[]>>;
  onChange: () => void;
};

/**
 * Live Delivered / Seen for the open DM; groups get live Delivered only.
 * With read receipts off the server sends no read event, so it stays at Delivered.
 * Returns the id of my newest seen message (null in groups).
 */
export function useMessageReceipts(o: Options): string | null {
  const { conversationId, me, peerUserId, isGroup, messages, setMessages, onChange } = o;
  // Kept so an event that beats the send ack still lands once the message has its server id.
  const readAtRef = useRef('');
  const deliveredRef = useRef(new Set<string>());
  const [events, setEvents] = useState(0);

  useEffect(() => {
    if (!conversationId || (!isGroup && !peerUserId)) return undefined;
    // In a group any member other than me counts.
    const fromOther = (id: string) => (isGroup ? !isSameUser(id, me) : isSameUser(id, peerUserId));
    const unsubRead = callSocket.onMessagesRead(({ chatId, readByUserId, readAt }) => {
      if (isGroup || chatId !== String(conversationId) || !fromOther(readByUserId)) return;
      readAtRef.current = readAt;
      setEvents(n => n + 1);
    });
    const unsubDelivered = callSocket.onMessageDelivered(({ chatId, messageId, deliveredToUserId }) => {
      if (chatId !== String(conversationId) || !fromOther(deliveredToUserId)) return;
      deliveredRef.current.add(messageId);
      setEvents(n => n + 1);
    });
    return () => {
      unsubRead();
      unsubDelivered();
      readAtRef.current = '';
      deliveredRef.current = new Set();
    };
  }, [conversationId, isGroup, me, peerUserId]);

  useEffect(() => {
    if (!readAtRef.current && deliveredRef.current.size === 0) return;
    const apply = (list: ExtendedMessage[]) =>
      applyRead(applyDelivered(list, me, deliveredRef.current), me, readAtRef.current);
    if (apply(messages) === messages) return;
    setMessages(apply);
    onChange();
  }, [events, messages, me, setMessages, onChange]);

  return useMemo(() => (isGroup ? null : latestSeenOwnId(messages, me)), [isGroup, messages, me]);
}

/** Group "seen by" avatars: message id -> readers, moved live by the group `messages_read` event. */
export function useGroupSeen(
  conversationId: string | undefined,
  me: string,
  isGroup: boolean,
  messages: ExtendedMessage[],
): ReadonlyMap<string, string[]> {
  const [live, setLive] = useState<{ chatId: string; read: Map<string, number> }>({ chatId: '', read: new Map() });

  useEffect(() => {
    if (!conversationId || !isGroup) return undefined;
    const chat = String(conversationId);
    return callSocket.onMessagesRead(({ chatId, readerUserId, lastReadMessageId }) => {
      const upTo = Number(lastReadMessageId);
      if (chatId !== chat || !readerUserId || !Number.isFinite(upTo)) return;
      const reader = normalizeChatUserId(readerUserId) || readerUserId;
      setLive(prev => {
        const read = new Map(prev.chatId === chat ? prev.read : []);
        if ((read.get(reader) ?? 0) >= upTo) return prev;
        return { chatId: chat, read: read.set(reader, upTo) };
      });
    });
  }, [conversationId, isGroup]);

  const next = isGroup
    ? groupSeenByMessage(messages, me, live.chatId === String(conversationId) ? live.read : undefined)
    : NOBODY;
  // Same content keeps the same Map, so message rows re-render only when an avatar actually moves.
  const signature = JSON.stringify([...next]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => next, [signature]);
}

const NOBODY: ReadonlyMap<string, string[]> = new Map();

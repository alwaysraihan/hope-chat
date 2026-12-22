import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { callSocket } from '../services/callSocket';
import { applyDelivered, applyRead, isSameUser, latestSeenOwnId } from '../utils/receipts';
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

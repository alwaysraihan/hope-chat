import { useEffect, useState } from 'react';
import { useChats } from '../../context/ChatsContext';
import { isChatLocked, isChatUnlocked, lockKeyForId } from '../v2/chatLock';

/**
 * A screen that shows a locked chat's content asks for the passcode first, then comes back.
 * Returns true while the content must stay hidden. Checked when the screen opens.
 */
export function useLockGate(
  navigation: any,
  chatId: string | undefined,
  chatName: string,
  next: { route: string; params?: unknown },
): boolean {
  const { conversations } = useChats();
  const [key] = useState(() => (chatId ? lockKeyForId(chatId, conversations) : ''));
  const [locked] = useState(() => !!key && isChatLocked(key) && !isChatUnlocked(key));
  useEffect(() => {
    if (locked) navigation.replace('ChatUnlock', { chatId: key, chatName, next });
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);
  return locked;
}

import { useCallback, useMemo } from 'react';
import { useAppSelector } from '../../hooks/redux';
import { selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { normalizeChatUserId } from '../../utils/chatUserId';
import { resolveLiveKitRoomName } from '../../utils/livekitRoomId';
import type { ConversationSummary } from '../../context/ChatsContext';
import { isChatLocked, isChatUnlocked, lockKeyOf } from '../../services/v2/chatLock';

/**
 * Opens a chat the same way HomeScreen does, but sends locked chats through the unlock
 * screen first. HomeScreen can use this in navigateInbox() to get the gate for free.
 */
export function useOpenChat(navigation: { navigate: (...a: any[]) => void }) {
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);
  const profile = useAppSelector(selectHopenityProfile);
  const localUserId = useMemo(() => normalizeChatUserId(giftedChatUser?._id) || normalizeChatUserId(profile?.userId) || '', [giftedChatUser, profile]);
  return useCallback(
    (item: ConversationSummary) => {
      const params = {
        conversationId: item.id,
        displayName: item.name,
        avatarUrl: item.avatarUrl ?? undefined,
        liveKitRoom: resolveLiveKitRoomName({ conversationId: item.id, peerUserId: item.peerUserId, localUserId, isGroup: item.isGroup }),
      };
      const key = lockKeyOf(item);
      if (isChatLocked(key) && !isChatUnlocked(key)) {
        navigation.navigate('ChatUnlock', { chatId: key, chatName: item.name, avatarUrl: item.avatarUrl ?? null, next: { route: 'Inbox', params } });
      } else {
        navigation.navigate('Inbox', params);
      }
    },
    [navigation, localUserId],
  );
}

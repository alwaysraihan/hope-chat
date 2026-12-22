import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAppSelector } from '../../hooks/redux';
import { selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { normalizeChatUserId } from '../../utils/chatUserId';
import { callSocket } from '../../services/callSocket';
import { lockLeaveChatsSessions, onPrivacyChange, publishRedaction, setLockOwner, syncChatLocks } from '../../services/v2/chatLock';
import { syncNotificationPrivate } from '../../services/notifications/notificationShared';
import { scrubPrivateReminders } from '../../services/v2/reminderLocal';

/** Tells the iOS notification extension and the server which chats must not show names or text. */
const publishPrivateChats = () => {
  void syncNotificationPrivate();
  void publishRedaction();
  void scrubPrivateReminders();
};

/** Keeps chat locks in step with the user's other devices: on launch, on return to the app and on the live event. */
export function useChatLockSync(): void {
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);
  const profile = useAppSelector(selectHopenityProfile);
  const userId = normalizeChatUserId(giftedChatUser?._id) || normalizeChatUserId(profile?.userId) || '';
  useEffect(() => {
    if (!userId) return;
    void setLockOwner(userId).then(() => {
      publishPrivateChats();
      return syncChatLocks();
    });
    const changes = onPrivacyChange(publishPrivateChats);
    const off = callSocket.onChatLockUpdated(() => void syncChatLocks());
    const app = AppState.addEventListener('change', state => {
      if (state === 'background') lockLeaveChatsSessions();
      if (state !== 'active') return;
      publishPrivateChats(); // retries anything the server missed
      void syncChatLocks();
    });
    return () => {
      off();
      changes();
      app.remove();
    };
  }, [userId]);
}

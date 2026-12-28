/**
 * The real chat with a person, for opening it. Null when it can't be opened, and then the reason is already on
 * screen. A person's user id is never a chat id: opening a chat with it gives a screen where nothing can be sent.
 */
import { Alert, DeviceEventEmitter } from 'react-native';

import { Toast } from '../components/Toast';
import { RELOAD_CHAT_LIST_EVENT } from '../context/ChatsContext';
import { requestPeerChat, unblockPerson } from '../services/chatService';
import { rememberOpenedPeer } from '../services/openedPeers';

function confirmUnblock(name: string): Promise<boolean> {
  return new Promise(resolve => {
    Alert.alert(
      `You blocked ${name}`,
      'Unblock them to message or call.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Unblock', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export async function openablePeerChatId(p: {
  userId: string;
  name?: string | null;
  token: string | null | undefined;
  senderPageId?: string | null;
  targetPageId?: string | null;
}): Promise<string | null> {
  const failed = (message?: string | null) => {
    Toast.show(message || "Couldn't open the chat. Please try again.", 'error');
    return null;
  };
  if (!p.token) return failed();
  let chat = await requestPeerChat(p.userId, p.token, p.senderPageId, p.targetPageId);
  if (!chat.id && chat.reason === 'BLOCKED_BY_YOU') {
    if (!(await confirmUnblock(p.name?.trim() || 'this person'))) return null;
    if (!(await unblockPerson(p.userId, p.token))) return failed("Couldn't unblock. Please try again.");
    DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
    chat = await requestPeerChat(p.userId, p.token, p.senderPageId, p.targetPageId);
  }
  if (!chat.id) return failed(chat.message);
  if (!p.targetPageId) rememberOpenedPeer(chat.id, { userId: p.userId, name: p.name?.trim() || undefined, isV1Chat: !!chat.isV1Chat });
  return chat.id;
}

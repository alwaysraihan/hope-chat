import { NativeModules, Platform } from 'react-native';

type Native = { show(id: string, chatId: string, name: string): Promise<boolean>; forget(chatId: string): Promise<void> };
/** Read at call time; missing on iOS and in an app built before this module existed. */
const native = (): Native | undefined => (Platform.OS === 'android' ? NativeModules?.HopeChatConversation : undefined);

/** Android 13+: the person's (or group's) photo leads the notification just shown, with our icon as its badge. */
export async function showAsConversation(notificationId: string, chatId: string, name: string): Promise<void> {
  if (chatId) await native()?.show(notificationId, chatId, name).catch(() => false);
}

/** Android keeps the name and photo of chats shown that way. Drop one chat's, or all of them on sign-out. */
export async function forgetConversation(chatId = ''): Promise<void> {
  await native()?.forget(chatId).catch(() => undefined);
}

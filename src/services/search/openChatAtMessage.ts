/**
 * Open a chat scrolled to one message. Goes back to the thread when it is already underneath
 * (a plain `navigate` would push a second Inbox without a conversation id), else pushes it.
 */
export function openChatAtMessage(
  navigation: any,
  chatId: string,
  messageId: string,
  extra: Record<string, unknown> = {},
): void {
  const routes: { name: string; params?: any }[] = navigation.getState?.()?.routes ?? [];
  const inbox = [...routes].reverse().find(r => r.name === 'Inbox');
  const params = { conversationId: String(chatId), jumpToMessageId: String(messageId), chatId: String(chatId), ...extra };
  if (inbox && String(inbox.params?.conversationId) === String(chatId)) {
    navigation.popTo('Inbox', params, { merge: true });
  } else {
    navigation.push('Inbox', params);
  }
}

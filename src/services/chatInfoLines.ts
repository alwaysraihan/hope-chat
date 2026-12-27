/** Sends the info lines described in chatInfoLineText.ts. */
import { sealTextForChat } from './e2ee/sealForChat';
import { cachePlaintext } from './e2ee/sessionStore';
import { sendHopenityChatMessageResult } from './chatService';

export * from './chatInfoLineText';

type Chat = { id: string; isGroup?: boolean; isV1Chat?: boolean; peerUserId?: string | null };

/** Best effort: the setting itself is already saved, so a line that cannot be sent is dropped. */
export async function sendChatInfoLine(chat: Chat | undefined, text: string, token: string | null | undefined, localUserId: string | null | undefined): Promise<boolean> {
  const me = String(localUserId ?? '').trim();
  const isGroup = !!chat?.isGroup;
  if (!chat || !token || !me || me === 'me' || (!isGroup && !chat.peerUserId)) return false;
  try {
    const wire = await sealTextForChat({ token, chatId: chat.id, isGroup, localUserId: me, peerUserId: chat.peerUserId ?? null, plain: text });
    if (wire == null) return false;
    const res = await sendHopenityChatMessageResult(chat.id, wire, token, null, isGroup || !chat.isV1Chat);
    // Sealed for the other phones only: without its own copy, this phone shows "Sent before you signed in".
    if (res?.message?.id != null && wire !== text) cachePlaintext(String(res.message.id), text, { chat: String(chat.id) });
    return !!res?.message;
  } catch {
    return false;
  }
}

/**
 * Forward one message into a chat, sealed exactly like a composer send there:
 * `sealTextForChat` does the encryption, after the same group roster refresh
 * the chat screen does. Media and documents forward their CDN address (no
 * second upload), which travels inside the sealed content.
 */
import { sendHopenityChatMessageResult, uploadChatMedia } from './chatService';
import { openEncryptedMedia, parseEncryptedMedia } from './e2ee/encryptedMedia';
import { buildDocumentWire, extensionOfName, parseDocumentWire } from './v2/documentWire';
import { shouldEncryptOutgoingMessages } from './chatPrefs';
import { fetchGroupInfo } from './groupService';
import { readCachedGroupMembers, sameMembers, writeCachedGroupMembers } from './e2ee/groupMemberCache';
import { handleGroupMembersObserved } from './e2ee/groupRekey';
import { chatSupportsEncryptedMedia, isEndToEndWire, sealTextForChat } from './e2ee/sealForChat';
import { cachePlaintext } from './e2ee/sessionStore';
import type { ExtendedMessage } from '../components/types/chat';

/** What goes over the wire (before sealing) when this message is forwarded. */
export function forwardContent(message: ExtendedMessage): string {
  // A document's text is only its label; the file is in the wire.
  const wire = (message as { kindMeta?: { wire?: unknown } }).kindMeta?.wire;
  if (typeof wire === 'string') return wire;
  if (message.kind === 'file') return '';
  if (message.media) {
    const url = message.media.remoteUri ?? message.media.url ?? '';
    return /^https?:\/\//i.test(url) ? url : '';
  }
  return message.text || '';
}

const hasFileKey = (content: string) => !!(parseEncryptedMedia(content) ?? parseEncryptedMedia(parseDocumentWire(content)?.url));

/** An encrypted file goes on as it is; a chat that cannot open one gets a new, ordinary upload instead. */
async function contentFor(content: string, to: Parameters<typeof chatSupportsEncryptedMedia>[0]): Promise<string | null> {
  const doc = parseDocumentWire(content);
  const link = doc?.url ?? content;
  if (!hasFileKey(content) || (await chatSupportsEncryptedMedia(to))) return content;
  try {
    const path = `file://${await openEncryptedMedia(link)}`;
    if (doc) {
      const url = await uploadChatMedia(path, 'file', to.token, { fileName: `document.${extensionOfName(doc.name)}`, mimeType: doc.mime });
      return url && buildDocumentWire(url, doc.name, doc.size);
    }
    const kind = /\.(mp4|mov|m4v|3gp|webm|mkv|avi)$/i.test(link) ? 'video' : /\.(m4a|aac|mp3|wav|ogg|opus|caf)$/i.test(link) ? 'voice' : 'image';
    return await uploadChatMedia(path, kind, to.token);
  } catch {
    return null;
  }
}

export type ForwardTarget = {
  id: string;
  isGroup?: boolean;
  isV1Chat?: boolean;
  peerUserId?: string | null;
};

/** Same as opening the group: learn the live roster, rotate our key if someone left. */
async function refreshGroupRoster(chatId: string, token: string): Promise<void> {
  const info = await fetchGroupInfo(chatId, token);
  const ids = (info?.members ?? []).map(m => m.userId);
  if (ids.length === 0) return;
  if (!sameMembers(readCachedGroupMembers(chatId), ids)) writeCachedGroupMembers(chatId, ids);
  handleGroupMembersObserved(chatId, ids);
}

/** True only when the server took the message. */
export async function forwardToChat(args: {
  chat: ForwardTarget;
  content: string;
  token: string;
  localUserId: string;
  pageId: string | number | null;
}): Promise<boolean> {
  const { chat, content: original, token, localUserId, pageId } = args;
  if (!original || !token) return false;
  const chatId = String(chat.id);
  const isGroup = !!chat.isGroup;
  const clientId = `fwd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (isGroup && shouldEncryptOutgoingMessages()) await refreshGroupRoster(chatId, token);
  const to = { token, chatId, isGroup, localUserId, peerUserId: chat.peerUserId };
  const content = await contentFor(original, to);
  if (!content) return false;
  const sealed = await sealTextForChat({
    ...to,
    plain: content,
    ownId: clientId,
  });
  // An encrypted chat that cannot be sealed right now: never fall back.
  if (sealed == null) return false;
  if (hasFileKey(content) && !isEndToEndWire(sealed)) return false;

  const { message } = await sendHopenityChatMessageResult(
    chatId,
    sealed,
    token,
    pageId == null ? null : String(pageId),
    // Groups and v2-native DMs use v2; the same id can exist in v1.
    isGroup || !chat.isV1Chat,
    null,
    null,
    clientId,
  );
  if (!message) return false;
  if (message.id != null && sealed !== content) cachePlaintext(String(message.id), content, { chat: String(chatId) });
  return true;
}

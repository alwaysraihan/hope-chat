/**
 * Encrypt outgoing text for a chat: the ONE implementation used by the chat
 * screen and by a reply typed into a notification, so both produce exactly the
 * same wire format.
 *
 *  - Group: HCG2 sender keys when every member device can read them, else HCG1
 *    with the stable group key. `null` when a group that already went HCG2
 *    could not hand out its key (never downgrade).
 *  - DM:    HC2 when every peer device supports it, else HC1. `null` when an
 *    HC2 chat cannot be sealed (never downgrade).
 *
 * Needs no React state: the group key derives from the group id, the DM key
 * from the two user ids and the chat id.
 */
import { shouldEncryptOutgoingMessages } from '../chatPrefs';
import { deriveConversationMessageKey, encryptMessagePayload } from './conversationCrypto';
import { encryptGroupMessage } from './groupConversationCrypto';
import { buildGroupKeyring } from './groupKeyring';
import { readCachedGroupMembers } from './groupMemberCache';
import { canEncryptFiles } from './encryptedMedia';
import { groupEncryption, groupSupportsMedia, sealGroupMessage } from './groupSenderKeys';
import { peerEncryption, peerSupportsMedia, sealDirectMessage } from './peerSession';
import { rememberOwnMessage } from './secureMessaging';

export type SealChatArgs = {
  token: string;
  chatId: string;
  isGroup: boolean;
  localUserId: string;
  /** Required for a DM. */
  peerUserId?: string | null;
  plain: string;
  /** Client id of the message, to cache our own plaintext for single-use keys. */
  ownId?: string;
};

export async function sealTextForChat(args: SealChatArgs): Promise<string | null> {
  const { token, chatId, isGroup, localUserId, peerUserId, plain, ownId } = args;
  if (!shouldEncryptOutgoingMessages() || plain.length === 0) return plain;

  if (isGroup) {
    const members = readCachedGroupMembers(chatId) ?? [];
    if (token && localUserId) {
      const r = await sealGroupMessage(token, chatId, localUserId, members, plain);
      if (r.kind === 'refuse') return null;
      if (r.kind === 'sealed') {
        if (ownId) rememberOwnMessage(ownId, plain);
        return r.wire;
      }
    }
    return encryptGroupMessage(plain, buildGroupKeyring(chatId, members));
  }

  if (peerUserId && token) {
    const sealed = await sealDirectMessage(token, chatId, peerUserId, plain, localUserId);
    if (sealed.kind === 'refuse') return null;
    if (sealed.kind === 'sealed') {
      if (ownId) rememberOwnMessage(ownId, plain);
      return sealed.wire;
    }
  }
  if (!peerUserId || !localUserId || localUserId === 'me') return plain;
  return encryptMessagePayload(plain, deriveConversationMessageKey(localUserId, peerUserId, chatId));
}

/** May a file go to this chat end-to-end encrypted? Only when every phone in it can open one. */
export async function chatSupportsEncryptedMedia(
  a: Pick<SealChatArgs, 'token' | 'chatId' | 'isGroup' | 'localUserId' | 'peerUserId'>,
): Promise<boolean> {
  if (!shouldEncryptOutgoingMessages() || !canEncryptFiles() || !a.token || !a.localUserId) return false;
  if (!a.isGroup) return !!a.peerUserId && peerSupportsMedia(a.token, a.chatId, a.peerUserId);
  const members = readCachedGroupMembers(a.chatId) ?? [];
  return members.length > 0 && groupSupportsMedia(a.token, a.chatId, a.localUserId, members);
}

/** For the line in chat info: messages and files are separate, because an older phone can read one and not the other. */
export async function chatEncryption(
  a: Pick<SealChatArgs, 'token' | 'chatId' | 'isGroup' | 'localUserId' | 'peerUserId'>,
): Promise<'all' | 'messages' | 'mixed' | 'none' | null> {
  if (!shouldEncryptOutgoingMessages() || !a.token || !a.localUserId) return null;
  const members = a.isGroup ? readCachedGroupMembers(a.chatId) ?? [] : [];
  if (a.isGroup ? members.length === 0 : !a.peerUserId) return null;
  const state = a.isGroup
    ? await groupEncryption(a.token, a.chatId, a.localUserId, members)
    : await peerEncryption(a.token, a.chatId, a.peerUserId!);
  return state === 'all' && !canEncryptFiles() ? 'messages' : state;
}

/** End-to-end formats only: a file's key must never travel under the older key, which the server could work out. */
export const isEndToEndWire = (wire: string): boolean => /^HCG?2:/.test(wire);

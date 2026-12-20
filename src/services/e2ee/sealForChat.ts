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
import { sealGroupMessage } from './groupSenderKeys';
import { sealDirectMessage } from './peerSession';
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
    const sealed = await sealDirectMessage(token, chatId, peerUserId, plain);
    if (sealed.kind === 'refuse') return null;
    if (sealed.kind === 'sealed') {
      if (ownId) rememberOwnMessage(ownId, plain);
      return sealed.wire;
    }
  }
  if (!peerUserId || !localUserId || localUserId === 'me') return plain;
  return encryptMessagePayload(plain, deriveConversationMessageKey(localUserId, peerUserId, chatId));
}

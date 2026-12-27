/**
 * Decrypt a push notification's body ON THE DEVICE.
 *
 * The server forwards the encrypted envelope (`cipher`) and a neutral
 * placeholder ("🔒 New message") because it genuinely cannot read the message —
 * that is what end-to-end encryption means. But the DEVICE holds the key, so it
 * can show the real text in the banner. This is exactly how WhatsApp and
 * Telegram display plaintext notifications without the server ever seeing
 * plaintext.
 *
 * Everything here must work in the headless notification context: no React, and
 * only storage that is readable from a background JS context. The network is
 * used for one thing only, a group key still waiting in our mailbox.
 *  - DM keys derive from the two user ids + conversation id — purely local.
 *  - Group keys derive from the cached member list in MMKV, which ChatsContext
 *    warms for every visible group when the chat list loads.
 *
 * Fails closed: any missing piece returns null and the caller keeps the
 * server's placeholder. A wrong or partial decrypt must never be shown.
 */
import { store } from '../../redux/store';
import { readPersistedHopenityUser } from '../hopenitySharedAuth';
import {
  deriveConversationMessageKey,
  maybeDecryptContent,
} from '../e2ee/conversationCrypto';
import { decryptGroupForChat } from '../e2ee/groupKeyring';
import { syncSenderKeys } from '../e2ee/groupSenderKeys';
import { cachedPeerDeviceId } from '../e2ee/peerSession';
import { decryptIncoming } from '../e2ee/secureMessaging';
import { readPlaintext } from '../e2ee/sessionStore';
import { parseDocumentWire } from '../v2/documentWire';

const DM_PREFIX = 'HC1:';
const GROUP_PREFIX = 'HCG1:';

/**
 * Our own user id, resolved in a way that works in the NOTIFICATION context.
 *
 * Redux alone is not enough here. The store deliberately "always start[s] with
 * an empty session" and is hydrated by AuthBootstrap, which is a React
 * component — it never mounts in the headless JS context that handles a push
 * while the app is backgrounded or killed. So `auth.profile` was null exactly
 * when a notification needed it, the DM key could not be derived, and every
 * banner fell back to the server's "🔒 New message" placeholder.
 *
 * MMKV is readable from any JS context, so the persisted session blob is the
 * reliable source. Redux is still preferred when populated (app in foreground),
 * since it is the freshest.
 */
function localUserIdForNotification(): string {
  const fromRedux = String(
    store.getState().auth.profile?.userId ?? '',
  ).trim();
  if (fromRedux) return fromRedux;

  try {
    const u = readPersistedHopenityUser()?.user;
    return String(u?.user_id ?? u?.userId ?? u?.id ?? u?._id ?? '').trim();
  } catch {
    return '';
  }
}

function decryptedBody(
  data: Record<string, string>,
): string | null {
  const cipher = String(data.cipher ?? '').trim();
  if (!cipher) return null;

  const chatId = String(data.chatId ?? data.chat_id ?? '').trim();
  if (!chatId) return null;

  try {
    // HC2 / HCG2 — the real E2EE formats, whose keys are single-use. This is
    // the same call the thread makes, in the same JS process, with the same
    // ids: it saves the advanced session AND the text under the message id, so
    // the thread later reads that text instead of needing the key again.
    // Without a message id the text could not be saved, so nothing is opened.
    // (The iOS extension is a separate process and only ever reads: see nseKeys.ts.)
    if (cipher.startsWith('HC2:') || cipher.startsWith('HCG2:')) {
      const messageId = String(data.messageId ?? data.message_id ?? '').trim();
      if (!messageId) return null;
      const sender = String(data.sender_user_id ?? data.senderUserId ?? '').trim();
      decryptIncoming(messageId, chatId, cachedPeerDeviceId(sender) ?? '', cipher, undefined, {
        senderUserId: sender,
      });
      // Only a real decrypt is saved; every failure text is not.
      return readPlaintext(messageId, chatId);
    }

    if (cipher.startsWith(GROUP_PREFIX)) {
      const out = decryptGroupForChat(chatId, cipher);
      return out && out !== cipher ? out : null;
    }

    if (cipher.startsWith(DM_PREFIX)) {
      const localUserId = localUserIdForNotification();
      const peerUserId = String(
        data.sender_user_id ?? data.senderUserId ?? '',
      ).trim();
      if (!localUserId || !peerUserId) return null;
      const key = deriveConversationMessageKey(localUserId, peerUserId, chatId);
      const out = maybeDecryptContent(cipher, key);
      return out && out !== cipher ? out : null;
    }
  } catch {
    // Key derivation or decryption failed — keep the placeholder.
  }
  return null;
}

/**
 * A group message whose sender key has not reached this phone yet: the key is
 * normally waiting in our mailbox. Fetches it, but never holds the banner back long.
 */
export async function fetchMissingGroupKey(data: Record<string, string>, token: string): Promise<void> {
  if (!token || !String(data.cipher ?? '').trim().startsWith('HCG2:') || decryptedBody(data) != null) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    syncSenderKeys(token).then(() => undefined, () => undefined),
    new Promise<void>(resolve => { timer = setTimeout(resolve, 4000); }),
  ]);
  clearTimeout(timer);
}

/** The decrypted text to show; a document shows its name, never its link. */
export function decryptNotificationBody(data: Record<string, string>): string | null {
  const out = decryptedBody(data);
  const doc = parseDocumentWire(out);
  return doc ? `📎 ${doc.name}` : out;
}

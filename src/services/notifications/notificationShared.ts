/**
 * Minimal state shared with the iOS Notification Service Extension.
 *
 * The extension runs in its own process and cannot reach MMKV/JS, so it reads a
 * tiny JSON file from the App Group container instead. It needs exactly ONE
 * thing to decrypt HC1 (DM) and HCG1 (group) pushes: our own user id.
 *  - DM key    = HKDF(sorted(localUserId, senderUserId), chatId)  -> needs our id.
 *  - Group key = HKDF(groupId)                                     -> needs nothing.
 * No derived key, token, roster, or plaintext is ever written here. HC2
 * (double ratchet) is deliberately not decryptable by the extension.
 */
import { Platform } from 'react-native';
import RNFS from 'react-native-fs';

export const NSE_APP_GROUP = 'group.com.hopenity.shared';
export const NSE_SHARED_FILE = 'hopechat-nse-v1.json';

export type NseSharedPayload = { v: 1; userId: string };

export function buildNseSharedPayload(userId: string): NseSharedPayload {
  return { v: 1, userId };
}

/** Write (or, with a falsy id, remove) the extension's shared file. Best-effort. */
export async function syncNotificationSharedStore(
  userId: string | null | undefined,
): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    const dir = await RNFS.pathForGroup(NSE_APP_GROUP);
    if (!dir) return;
    const path = `${dir}/${NSE_SHARED_FILE}`;
    const id = String(userId ?? '').trim();
    if (!id) {
      if (await RNFS.exists(path)) await RNFS.unlink(path);
      return;
    }
    await RNFS.writeFile(path, JSON.stringify(buildNseSharedPayload(id)), 'utf8');
  } catch {
    // The banner simply keeps the server's text if this cannot be written.
  }
}

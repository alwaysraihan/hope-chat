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
 *
 * `previews` mirrors Settings > Notifications > "Show previews" (off by
 * default). The extension only replaces the banner text when it is true, the
 * same rule the Android banner follows.
 */
import { Platform } from 'react-native';
import RNFS from 'react-native-fs';

export const NSE_APP_GROUP = 'group.com.hopenity.shared';
export const NSE_SHARED_FILE = 'hopechat-nse-v1.json';

export type NseSharedPayload = { v: 1; userId: string; previews: boolean };

export function buildNseSharedPayload(userId: string, previews = false): NseSharedPayload {
  return { v: 1, userId, previews: previews === true };
}

let lastUserId = '';

/** Write (or, with a falsy id, remove) the extension's shared file. Best-effort. */
export async function syncNotificationSharedStore(
  userId: string | null | undefined,
  previews = false,
): Promise<void> {
  lastUserId = String(userId ?? '').trim();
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
    await RNFS.writeFile(path, JSON.stringify(buildNseSharedPayload(id, previews)), 'utf8');
  } catch {
    // The banner simply keeps the server's text if this cannot be written.
  }
}

/** The previews setting changed: rewrite the file for the signed-in user. */
export async function syncNotificationPreviews(previews: boolean): Promise<void> {
  if (!lastUserId) return;
  await syncNotificationSharedStore(lastUserId, previews);
}

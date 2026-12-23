/**
 * Minimal state shared with the iOS Notification Service Extension.
 *
 * The extension runs in its own process and cannot reach MMKV/JS, so it reads a
 * tiny JSON file from the App Group container instead. It needs exactly ONE
 * thing to decrypt HC1 (DM) and HCG1 (group) pushes: our own user id.
 *  - DM key    = HKDF(sorted(localUserId, senderUserId), chatId)  -> needs our id.
 *  - Group key = HKDF(groupId)                                     -> needs nothing.
 * No derived key, token, roster, or plaintext is ever written here. What HC2
 * and HCG2 need goes in a separate, encrypted file: see nseKeys.ts.
 *
 * `private` lists locked and hidden chats as scoped keys ("v1:5", "v2:9"), nothing
 * else about them: the extension shows generic text for those. `bn` picks its language.
 *
 * `previews` mirrors Settings > Notifications > "Show previews" (on
 * unless turned off). The extension shows the message only when it is true and generic
 * text otherwise, the same rule the Android banner follows.
 */
import { Platform } from 'react-native';
import RNFS from 'react-native-fs';

export const NSE_APP_GROUP = 'group.com.hopenity.shared';
export const NSE_SHARED_FILE = 'hopechat-nse-v1.json';

export type NseSharedPayload = { v: 1; userId: string; previews: boolean; muted: string[]; private?: string[]; bn?: true };

/** `muted` = chat ids the user muted; the extension plays those silently. */
export function buildNseSharedPayload(
  userId: string,
  previews = false,
  muted: readonly string[] = [],
  privateKeys: readonly string[] = [],
  bn = false,
): NseSharedPayload {
  const clean = (list: readonly string[]) => Array.from(
    new Set(list.map(m => String(m ?? '').trim()).filter(m => m.length > 0)),
  );
  const secret = clean(privateKeys);
  return {
    v: 1, userId, previews: previews === true, muted: clean(muted),
    ...(secret.length ? { private: secret } : {}),
    ...(bn ? { bn: true as const } : {}),
  };
}

function currentPrivate(): string[] {
  try {
    // Lazy: chatLock pulls in the keychain and storage modules.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return (require('../v2/chatLock').privateChatKeys() as string[]) ?? [];
  } catch {
    return [];
  }
}

function currentBn(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('../chatPrefs').getAppLanguage() === 'bn';
  } catch {
    return false;
  }
}

/**
 * Should this push be shown quietly (no sound, low importance)? Only chat
 * MESSAGE pushes are ever muted: calls and donation requests must still ring.
 */
export function shouldSilenceNotification(
  type: string | undefined,
  chatId: string | undefined,
  mutedIds: readonly string[],
): boolean {
  if ((type ?? '').toUpperCase() !== 'MESSAGE') return false;
  const id = String(chatId ?? '').trim();
  return id.length > 0 && mutedIds.includes(id);
}

/** The keys that let the extension read a message; removed on logout and with previews off. */
function shareKeys(on: boolean): void {
  try {
    // Lazy: this module is also loaded where the encryption stores are not needed.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('./nseKeys').setNseKeySharing(on);
  } catch {
    /* banners fall back to "New message" */
  }
}

let lastUserId = '';
let lastPreviews = false;
let lastMuted: string[] | null = null;

function currentMuted(): string[] {
  if (lastMuted) return lastMuted;
  try {
    // Lazy: chatPrefs imports this module to push mute changes.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return (require('../chatPrefs').getMutedConversationIds() as string[]) ?? [];
  } catch {
    return [];
  }
}

/** One file operation at a time: a late delete used to remove the file a sign-in had just written. */
let queue: Promise<void> = Promise.resolve();

/** Write (or, with a falsy id, remove) the extension's shared file. Best-effort. */
export function syncNotificationSharedStore(
  userId: string | null | undefined,
  previews = false,
  muted?: readonly string[],
): Promise<void> {
  lastUserId = String(userId ?? '').trim();
  lastPreviews = previews === true;
  if (muted) lastMuted = [...muted];
  if (Platform.OS !== 'ios') return Promise.resolve();
  shareKeys(lastUserId.length > 0 && lastPreviews);
  queue = queue.then(writeSharedFile);
  return queue;
}

/** Always writes the newest state, however many changes were queued. */
async function writeSharedFile(): Promise<void> {
  try {
    const dir = await RNFS.pathForGroup(NSE_APP_GROUP);
    if (!dir) return;
    const path = `${dir}/${NSE_SHARED_FILE}`;
    const id = lastUserId;
    if (!id) {
      if (await RNFS.exists(path)) await RNFS.unlink(path);
      return;
    }
    await RNFS.writeFile(path, JSON.stringify(buildNseSharedPayload(id, lastPreviews, currentMuted(), currentPrivate(), currentBn())), 'utf8');
  } catch {
    // The banner simply keeps the server's text if this cannot be written.
  }
}

/** The previews setting changed: rewrite the file for the signed-in user. */
export async function syncNotificationPreviews(previews: boolean): Promise<void> {
  if (!lastUserId) return;
  await syncNotificationSharedStore(lastUserId, previews);
}

let lastPrivate = '';

/** Locked or hidden chats changed: rewrite the file for the signed-in user. */
export async function syncNotificationPrivate(): Promise<void> {
  const next = currentPrivate().join(',');
  if (!lastUserId || next === lastPrivate) return;
  lastPrivate = next;
  await syncNotificationSharedStore(lastUserId, lastPreviews);
}

/** The muted chat list changed: rewrite the file for the signed-in user. */
export async function syncNotificationMuted(muted: readonly string[]): Promise<void> {
  lastMuted = [...muted];
  if (!lastUserId) return;
  await syncNotificationSharedStore(lastUserId, lastPreviews);
}

import { createMMKV, type MMKV } from 'react-native-mmkv';

/**
 * Message requests the user deleted on this phone.
 * BACKEND: GET /v1/chats/requests ignores ChatUserPreference.deletedAt, so deleted requests come back
 * on refresh. Remove this once the server filters them. A message newer than the delete shows it again.
 */
let _store: MMKV | null = null;
const store = () => (_store ??= createMMKV({ id: 'hopechat-deleted-requests' }));
const key = (chatId: string, v2: boolean) => `${v2 ? 'v2' : 'v1'}:${chatId}`;

export const rememberDeletedRequest = (chatId: string, v2: boolean, at = Date.now()): void => store().set(key(chatId, v2), at);

export const isRequestDeleted = (chatId: string, v2: boolean, lastMessageAt?: string | number | Date | null): boolean => {
  const at = store().getNumber(key(chatId, v2));
  if (!at) return false;
  const last = lastMessageAt ? new Date(lastMessageAt).getTime() : 0;
  return !(last > at);
};

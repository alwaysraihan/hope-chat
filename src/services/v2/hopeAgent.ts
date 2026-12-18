import { createMMKV, type MMKV } from 'react-native-mmkv';

/**
 * Hope, the personal AI agent, is not live yet. Joining only remembers the choice on this phone.
 * BACKEND: add a per-user waitlist flag (and the launch push), then send it from joinHopeList.
 */
let _store: MMKV | null = null;
const store = () => (_store ??= createMMKV({ id: 'hopechat-hope-agent' }));
const key = (userId: string) => `waitlist.${userId || 'me'}`;

export const isOnHopeList = (userId: string): boolean => store().getBoolean(key(userId)) ?? false;
export const joinHopeList = (userId: string): void => store().set(key(userId), true);

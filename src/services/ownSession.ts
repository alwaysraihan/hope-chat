/**
 * Which login this phone opens HopeChat with.
 *
 * Either HopeChat follows the account signed in to Hopenity ("Continue as ..."), or the person chose an account here
 * (email login, or another saved account). A chosen one is kept in HopeChat's own store. It is never written to the
 * store shared with Hopenity: Hopenity reads its own login from there and would change accounts too.
 */
import { Platform } from 'react-native';
import { createMMKV, type MMKV } from 'react-native-mmkv';
import { SHARED_HOPENITY_AUTH_MMKV_ENCRYPTION_KEY } from '../constants/sharedHopenityAuthVault';
import { clearAutoLoginAck, getOwnAccount, isAutoLoginAcked, markAutoLoginAcked, setOwnAccount } from './chatPrefs';
import { persistHopenityUser, readPersistedHopenityUser, userIdFromBlob, type HopenityPersistedUserBlob } from './hopenitySharedAuth';
import { normalizeHopenityPersistedBlob } from './hopenitySessionNormalize';

const KEY = 'session';
const REFUSED = 'refused';
let kv: MMKV | null = null;
const store = () => (kv ??= createMMKV({ id: 'hopechat-own-session-v1', encryptionKey: SHARED_HOPENITY_AUTH_MMKV_ENCRYPTION_KEY }));

/** The person chose this account in HopeChat: Hopenity's login must not replace it. */
export function chooseOwnAccount(blob: HopenityPersistedUserBlob): void {
  clearAutoLoginAck();
  setOwnAccount(userIdFromBlob(blob));
  store().set(KEY, JSON.stringify(blob));
  store().remove(REFUSED);
}

/** The person continued with the account signed in to Hopenity. */
export function followHopenity(blob: HopenityPersistedUserBlob): void {
  // Android asks Hopenity's app for its login. When that app does not answer, this copy keeps the person signed in.
  // On the iPhone both apps read one store: Hopenity's login is already there and stays untouched.
  if (Platform.OS === 'android') persistHopenityUser(blob);
  markAutoLoginAcked(); // also ends an own account
  store().remove(KEY);
  store().remove(REFUSED); // it was just accepted
}

/** Logged out: the next start shows the sign-in screen, whoever is signed in to Hopenity. */
export function forgetSession(): void {
  clearAutoLoginAck();
  store().remove(KEY);
}

/** The own account got a newer login. */
export function refreshOwnSession(blob: HopenityPersistedUserBlob): void {
  const own = getOwnAccount();
  if (own && userIdFromBlob(blob) === own) store().set(KEY, JSON.stringify(blob));
}

/** The login to open the app with, also readable while the phone is locked. null: show the sign-in screen. */
export function sessionToRestore(): HopenityPersistedUserBlob | null {
  try {
    const own = getOwnAccount();
    let blob: HopenityPersistedUserBlob | null = null;
    if (own) {
      const raw = store().getString(KEY);
      blob = raw ? normalizeHopenityPersistedBlob(JSON.parse(raw)) : null;
      if (blob && userIdFromBlob(blob) !== own) blob = null;
    } else if (isAutoLoginAcked()) {
      blob = normalizeHopenityPersistedBlob(readPersistedHopenityUser());
    }
    return blob?.token && !isRefused(blob.token) ? blob : null;
  } catch {
    return null;
  }
}

// Only the end of the token is kept: enough to know it again, useless to anyone else.
const tail = (token: string) => token.slice(-24);
/** The server ended this login for good. Opening the app with it again would only flash the chat list. */
export const markRefused = (token: string) => store().set(REFUSED, tail(token));
export const isRefused = (token: string) => store().getString(REFUSED) === tail(token);

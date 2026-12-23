import { createMMKV, type MMKV } from 'react-native-mmkv';

/**
 * HopeChat 2.0 notification preferences that chatPrefs.ts does not hold yet.
 * Stored on the device only (no backend field exists for these).
 */
let _store: MMKV | null = null;
function store(): MMKV {
  if (!_store) _store = createMMKV({ id: 'hopechat-notif-v2' });
  return _store;
}

const K_PREVIEWS = 'lock_screen_previews_v1';

/** What a banner says while previews are off. */
export const PRIVATE_PREVIEW_TEXT = 'New message';

/** Banners show the message, as in WhatsApp and Messenger, unless the person turned that off. */
export function getLockScreenPreviews(): boolean {
  try {
    return store().getBoolean(K_PREVIEWS) !== false;
  } catch {
    return false;
  }
}

export function setLockScreenPreviews(v: boolean): void {
  try {
    store().set(K_PREVIEWS, v);
  } catch {
    /* ignore */
  }
}

const K_IN_APP_SOUNDS = 'in_app_sounds_v1';

/** Sounds inside the app (the "sent" tick) are ON unless turned off. */
export function getInAppSounds(): boolean {
  try {
    return store().getBoolean(K_IN_APP_SOUNDS) !== false;
  } catch {
    return true;
  }
}

export function setInAppSounds(v: boolean): void {
  try {
    store().set(K_IN_APP_SOUNDS, v);
  } catch {
    /* ignore */
  }
}

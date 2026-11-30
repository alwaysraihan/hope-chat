import { AppState } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import { API_BASE_URL } from '../config/env';

/**
 * Server switches from GET /api/v1/app/config (admin: Application config).
 *
 * chat.e2eeEnabled is the encryption kill switch: when the admin turns it off,
 * new messages go out as plain text (stored as normal messages) so people keep
 * chatting while an encryption problem is fixed. Reading old encrypted messages
 * is unaffected. The last value is kept on the device, so a cold start without
 * network behaves the same as the last time the app was online.
 */
type RemoteConfig = { chat?: { e2eeEnabled?: boolean } };

const kv = createMMKV({ id: 'hopechat-app-config-v1' });
const K_E2EE = 'chat.e2eeEnabled';
const REFRESH_MS = 5 * 60 * 1000;

let lastFetch = 0;

/** Server allows end-to-end encryption (true unless the admin switched it off). */
export function serverAllowsE2ee(): boolean {
  try {
    return kv.getBoolean(K_E2EE) !== false;
  } catch {
    return true;
  }
}

export async function refreshAppConfig(force = false): Promise<void> {
  if (!force && Date.now() - lastFetch < REFRESH_MS) return;
  lastFetch = Date.now();
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/app/config`);
    if (!res.ok) return;
    const json = await res.json();
    const cfg = (json?.responseObject ?? json) as RemoteConfig;
    if (typeof cfg?.chat?.e2eeEnabled === 'boolean') kv.set(K_E2EE, cfg.chat.e2eeEnabled);
  } catch {
    // Offline: keep the last known value.
  }
}

let started = false;
/** Fetch now and whenever the app comes back to the foreground. Call once at startup. */
export function startAppConfigSync(): void {
  if (started) return;
  started = true;
  void refreshAppConfig(true);
  AppState.addEventListener('change', s => {
    if (s === 'active') void refreshAppConfig();
  });
}

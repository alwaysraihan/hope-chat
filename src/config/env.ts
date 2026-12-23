/**
 * Reads keys from `.env` at **bundle** time (`react-native-dotenv` → `@env`).
 * Copy `.env.example` → `.env` and fill values. Restart Metro after edits.
 *
 * Everything imported here ends up inside the published app, where anyone can read it:
 * never import a server key or secret, even though `.env` itself is gitignored.
 */

import {
  API_BASE_URL as E_API_BASE_URL,
  LIVEKIT_ANDROID_PUBLISH_VIDEO as E_LIVEKIT_ANDROID_PUBLISH_VIDEO,
  LIVEKIT_DEV_TOKEN as E_LIVEKIT_DEV_TOKEN,
  LIVEKIT_TOKEN_SERVICE_URL as E_LIVEKIT_TOKEN_SERVICE_URL,
  LIVEKIT_URL as E_LIVEKIT_URL,
  LIVEKIT_WS_URL as E_LIVEKIT_WS_URL,
} from '@env';

function trim(v: string | undefined): string {
  return typeof v === 'string' ? v.trim() : '';
}

export const API_BASE_URL =
  trim(E_API_BASE_URL) || 'https://api.hopenity.com';

export const LIVEKIT_URL =
  trim(E_LIVEKIT_URL) || 'https://hopetalk.hopenity.com';

/** Same base as LIVEKIT unless you override in `.env`. */
export const LIVEKIT_TOKEN_SERVICE_URL =
  trim(E_LIVEKIT_TOKEN_SERVICE_URL) || LIVEKIT_URL;

export const LIVEKIT_WS_URL = trim(E_LIVEKIT_WS_URL);

/** Dev bypass only: never part of a release build. */
export const LIVEKIT_DEV_TOKEN = __DEV__ ? trim(E_LIVEKIT_DEV_TOKEN) : '';

/**
 * Android: publishing camera on LiveKit connect can crash some OEM WebRTC stacks.
 * Set `LIVEKIT_ANDROID_PUBLISH_VIDEO=true` in `.env` to opt in after validating devices.
 */
export function liveKitAndroidPublishVideoEnabled(): boolean {
  const v = trim(E_LIVEKIT_ANDROID_PUBLISH_VIDEO).toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

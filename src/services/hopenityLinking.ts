import { Linking, Platform } from 'react-native';
import {
  HOPENITY_IOS_SCHEME,
  PLAY_STORE_MARKET_URL,
  PLAY_STORE_WEB_URL,
  APP_STORE_URL,
  APP_STORE_WEB_URL,
} from '../constants/hopenity';
import { hopenityProfileUrl } from '../utils/peerProfile';

const ANDROID_HOPENITY_URI = 'hopenity://hopenity.com/';
// Special path Hopenity handles to send the auth token back to HopeChat.
// When Hopenity receives this deep link it calls openHopeChat() which fires
// hopechat://auth?token=... back, completing the login handshake.
const ANDROID_AUTH_REQUEST_URI = 'hopenity://hopenity.com/hopechat-auth-request';
const IOS_AUTH_REQUEST_URI = `${HOPENITY_IOS_SCHEME}hopechat-auth-request`;

export async function canOpenHopenity(): Promise<boolean> {
  try {
    if (Platform.OS === 'ios') {
      return await Linking.canOpenURL(HOPENITY_IOS_SCHEME);
    }
    return await Linking.canOpenURL(ANDROID_HOPENITY_URI);
  } catch {
    return false;
  }
}

/**
 * Open a link and report whether anything took it. Never ask canOpenURL first:
 * Android 11+ package visibility and iOS LSApplicationQueriesSchemes make it
 * answer "no" for apps that are installed.
 */
async function tryOpen(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

/** Open the Hopenity app; its store page when it is not installed. */
export async function openHopenityBestEffort(): Promise<void> {
  if (await tryOpen(ANDROID_HOPENITY_URI)) return;
  await openPlayStore();
}

/**
 * The hoppi shop inside the Hopenity app (Hopenity routes hopenity://hoppi.live/
 * to its own shop screen); the hoppi.live website when Hopenity is not installed.
 */
export async function openHoppiShop(): Promise<void> {
  if (await tryOpen('hopenity://hoppi.live/')) return;
  await tryOpen('https://hoppi.live/');
}

/**
 * Open Hopenity with a special path that signals "please send back the
 * current auth token so HopeChat can log in".
 *
 * Flow (Messenger-like):
 *  1. HopeChat LoginScreen shows "Sign in with Hopenity" (no session yet).
 *  2. User taps it → this function opens Hopenity.
 *  3. Hopenity's deep-link handler detects `hopechat-auth-request` and
 *     calls openHopeChat() which fires hopechat://auth?token=...&user=...
 *  4. HopeChat's App.tsx receives the deep link → setPendingAuthLink →
 *     LoginScreen processes it → user is logged in with "Continue as {name}".
 *
 * Falls back to plain app open or Play Store if Hopenity isn't installed.
 */
export async function openHopenityForAuthRequest(): Promise<void> {
  const authUri =
    Platform.OS === 'ios' ? IOS_AUTH_REQUEST_URI : ANDROID_AUTH_REQUEST_URI;
  try {
    await Linking.openURL(authUri);
    return;
  } catch {
    /* fall through to generic open */
  }
  await openHopenityBestEffort();
}

/** Open Hopenity in this platform's store: App Store on iOS, Play Store on Android. */
export async function openPlayStore(): Promise<void> {
  const [native, web] =
    Platform.OS === 'ios' ? [APP_STORE_URL, APP_STORE_WEB_URL] : [PLAY_STORE_MARKET_URL, PLAY_STORE_WEB_URL];
  try {
    await Linking.openURL(native);
  } catch {
    await Linking.openURL(web).catch(() => undefined);
  }
}

/**
 * Open a hopenity.com path inside the Hopenity app, falling back to the web.
 *
 * Always tries the `hopenity://` custom scheme first, on both platforms.
 * Hopenity registers it in CFBundleURLSchemes (iOS) and an intent-filter
 * (Android), and Hope Chat lists it under LSApplicationQueriesSchemes so
 * the OS lets Hope Chat hand links to it.
 *
 * The HTTPS URL is only a fallback. Relying on it to open the app means relying
 * on Universal Links, which need a valid apple-app-site-association served as
 * application/json from the domain — and canOpenURL can never detect the
 * failure, because Safari claims every http(s) URL.
 */
async function openHopenityPath(path: string): Promise<void> {
  const clean = path.replace(/^\/+/, '');
  const webUrl = `https://hopenity.com/${clean}`;
  const deepLink = `hopenity://hopenity.com/${clean}`;

  if (await tryOpen(deepLink)) return;
  await tryOpen(webUrl);
}

/**
 * Open a public hopenity.com link as-is. The OS hands it to the Hopenity app
 * through App Links / Universal Links when it is installed, and to the browser
 * otherwise. Profiles go this way rather than through the `hopenity://` scheme,
 * which did not land on the profile.
 */
async function openHopenityWeb(path: string): Promise<void> {
  const clean = path.replace(/^\/+/, '');
  try {
    await Linking.openURL(`https://hopenity.com/${clean}`);
  } catch {
    /* nothing else to try */
  }
}

export async function openHopenityPost(postId: string | number): Promise<void> {
  const id = String(postId ?? '').trim();
  if (!id) { await openHopenityBestEffort(); return; }
  await openHopenityPath(`post/${id}`);
}

/**
 * https://hopenity.com/user/{username} — the site also resolves a user id in
 * that slot (Hopenity's own share links fall back to the id), so either works.
 */
export async function openHopenityProfile(usernameOrId: string | number): Promise<void> {
  const url = hopenityProfileUrl(usernameOrId);
  if (!url) { await openHopenityBestEffort(); return; }
  try {
    await Linking.openURL(url);
  } catch {
    /* nothing else to try */
  }
}

/** https://hopenity.com/page/{pagename} — a page id is accepted too. */
export async function openHopenityPage(pageNameOrId: string | number): Promise<void> {
  const id = String(pageNameOrId ?? '').trim();
  if (!id) { await openHopenityBestEffort(); return; }
  await openHopenityWeb(`page/${encodeURIComponent(id)}`);
}

/** hoppi.live product / seller. Dispatched by host, so the host must survive. */
async function openHoppiPath(path: string): Promise<void> {
  const clean = path.replace(/^\/+/, '');
  const webUrl = `https://hoppi.live/${clean}`;
  const deepLink = `hopenity://hoppi.live/${clean}`;

  if (await tryOpen(deepLink)) return;
  await tryOpen(webUrl);
}

export async function openHoppiProduct(ref: string | number): Promise<void> {
  const id = String(ref ?? '').trim();
  if (!id) return;
  await openHoppiPath(`product/${id}`);
}

export async function openHoppiSeller(sellerId: string | number): Promise<void> {
  const id = String(sellerId ?? '').trim();
  if (!id) return;
  await openHoppiPath(`seller/${id}`);
}

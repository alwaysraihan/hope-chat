/** Android Play / package id for sibling Hopenity app. */
export const HOPENITY_PACKAGE_ID = 'com.hopenity';

/** iOS — add this scheme under URL Types in Hopenity if you deep-link SSO. */
export const HOPENITY_IOS_SCHEME = 'hopenity://';

/** App Group identifier — must match iOS entitlements on both Hope Chat and Hopenity. */
export const HOPENITY_APP_GROUP = 'group.com.hopenity.shared';

export const PLAY_STORE_MARKET_URL = `market://details?id=${HOPENITY_PACKAGE_ID}`;
export const PLAY_STORE_WEB_URL = `https://play.google.com/store/apps/details?id=${HOPENITY_PACKAGE_ID}`;

/** Hopenity on the App Store (iOS installs it from here, never a Play link). */
export const HOPENITY_APP_STORE_ID = '6785692351';
export const APP_STORE_URL = `itms-apps://apps.apple.com/app/id${HOPENITY_APP_STORE_ID}`;
export const APP_STORE_WEB_URL = `https://apps.apple.com/app/hopenity/id${HOPENITY_APP_STORE_ID}`;

/**
 * Where the button of an official update goes. The link comes from the admin page
 * (admin_web `hopechatLinks.ts` lists the same keys): `hopechat://<key>` is a screen here,
 * a Hopenity or Hoppi address opens in the Hopenity app, any other https page in the browser.
 */
export type OfficialTarget =
  | { kind: 'screen'; name: string; params?: object }
  | { kind: 'chat'; peerId: string; name: string }
  | { kind: 'hopenity'; app: string; web: string }
  | { kind: 'web'; web: string };

const tab = (screen: string) => ({ name: 'BottomTab', params: { screen } });
export const OFFICIAL_SCREENS: Record<string, { name: string; params?: object }> = {
  chats: tab('Home'), booking: tab('Booking'), story: tab('Story'), alerts: tab('Notifications'), menu: tab('Menu'),
  'new-message': { name: 'NewChat' }, 'new-group': { name: 'NewGroup' }, search: { name: 'Search' }, requests: { name: 'MessageRequests' },
  archive: { name: 'Archive' }, 'create-story': { name: 'CreateStory' }, chithi: { name: 'Chirkut' }, 'hope-ai': { name: 'BottomTab', params: { screen: 'Home', params: { hope: true } } },
  calls: { name: 'CallHistory' }, 'my-bookings': { name: 'MyBookings' }, 'booking-dashboard': { name: 'CreatorDashboard' },
  'booking-rules': { name: 'BookingRules' }, 'premium-calls': { name: 'PremiumCallSetup' }, saved: { name: 'SavedMessages' },
  scheduled: { name: 'ScheduledMessages' }, mentions: { name: 'Mentions' }, 'quick-replies': { name: 'QuickReplies' },
  themes: { name: 'Theme' }, 'word-effects': { name: 'WordEffects' }, stickers: { name: 'StickerStore' }, 'data-saver': { name: 'DataSaver' },
  'locked-chats': { name: 'ChatLockedChats' }, 'hidden-chats': { name: 'HiddenChatsSettings' }, blocked: { name: 'BlockedPeople' },
  devices: { name: 'Devices' }, storage: { name: 'Storage' }, encryption: { name: 'EncryptionSetup' }, sounds: { name: 'NotificationsSounds' },
  'read-receipts': { name: 'ReadReceipts' }, settings: { name: 'Settings' }, 'report-problem': { name: 'ReportProblem' },
  'typing-indicator': { name: 'TypingIndicator' }, 'message-permissions': { name: 'MessagePermissions' }, 'auto-save': { name: 'AutoSavePhotos' },
  'chat-lock': { name: 'ChatLockSettings' }, info: { name: 'OfficialInfo' },
};

/** Paths the Hopenity app opens itself; its other pages exist only on the website. */
const IN_APP = /^\/?$|^\/(home|profile)\/?$|^\/(post|post_id|feels|user|id|page|pages|page-profile|group|groups|contest|chithi|chirkut|hangout)\/[^/]/i;
/** The same, for screens that need no id (Hopenity's LINK_SCREENS). */
const IN_APP_SCREEN =
  /^\/(notifications|create-post|feels|contests|groups|hangouts|wallet|monetization|verify-account|edit-profile|saved|referral|settings|support)\/?$/i;
/** Of those, the ones the website does not have: without the app, offer the app. */
const APP_ONLY = /^\/(create-post|hangouts?|monetization|referral|support)(\/|$)/i;

export function officialTarget(link: string | undefined): OfficialTarget | null {
  const raw = (link ?? '').trim();
  const own = /^hopechat:\/\/([a-z][a-z0-9-]*)(?:\/([A-Za-z0-9_-]+))?(?:\?(.*))?$/.exec(raw);
  if (own) {
    const [, key, id, query = ''] = own;
    if (id && (key === 'book' || key === 'person' || key === 'chat')) {
      const typed = /(?:^|&)name=([^&]*)/.exec(query)?.[1] ?? '';
      let name = '';
      try { name = decodeURIComponent(typed.replace(/\+/g, ' ')); } catch { /* a badly written name: use the fallback */ }
      if (key === 'chat') return { kind: 'chat', peerId: id, name };
      if (key === 'person') return { kind: 'screen', name: 'BookingPerson', params: { userId: id, name: name || 'Creator' } };
      return { kind: 'screen', name: 'BookCall', params: { targetUserId: id, targetName: name || 'Creator' } };
    }
    if (key === 'join' && id) return { kind: 'screen', name: 'JoinGroup', params: { inviteCode: id } };
    const to = id || !Object.prototype.hasOwnProperty.call(OFFICIAL_SCREENS, key) ? undefined : OFFICIAL_SCREENS[key];
    return to ? { kind: 'screen', ...to } : null;
  }
  const site = /^https:\/\/([a-z0-9.-]+)([/?#].*)?$/i.exec(raw);
  if (!site) return null;
  const host = site[1].toLowerCase().replace(/^www\./, '');
  const rest = site[2] ?? '/';
  const path = rest.split(/[?#]/)[0];
  if (host === 'hoppi.live' || (host === 'hopenity.com' && (IN_APP.test(path) || IN_APP_SCREEN.test(path)))) {
    const appOnly = host === 'hopenity.com' && APP_ONLY.test(path);
    return { kind: 'hopenity', app: `hopenity://${host}${rest}`, web: appOnly ? 'https://hopenity.com/get' : raw };
  }
  return { kind: 'web', web: raw };
}

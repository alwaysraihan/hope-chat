/**
 * Where the button of an official update goes. The link comes from the admin page
 * (admin_web `hopechatLinks.ts` lists the same keys): `hopechat://<key>` is a screen here,
 * a Hopenity or Hoppi address opens in the Hopenity app, any other https page in the browser.
 */
export type OfficialTarget =
  | { kind: 'screen'; name: string; params?: object }
  | { kind: 'hopenity'; app: string; web: string }
  | { kind: 'web'; web: string };

const tab = (screen: string) => ({ name: 'BottomTab', params: { screen } });
export const OFFICIAL_SCREENS: Record<string, { name: string; params?: object }> = {
  chats: tab('Home'), booking: tab('Booking'), story: tab('Story'), alerts: tab('Notifications'), menu: tab('Menu'),
  'new-message': { name: 'NewChat' }, 'new-group': { name: 'NewGroup' }, search: { name: 'Search' }, requests: { name: 'MessageRequests' },
  archive: { name: 'Archive' }, 'create-story': { name: 'CreateStory' }, chithi: { name: 'Chirkut' }, 'hope-ai': { name: 'HopeAI' },
  calls: { name: 'CallHistory' }, 'my-bookings': { name: 'MyBookings' }, 'booking-dashboard': { name: 'CreatorDashboard' },
  'booking-rules': { name: 'BookingRules' }, 'premium-calls': { name: 'PremiumCallSetup' }, saved: { name: 'SavedMessages' },
  scheduled: { name: 'ScheduledMessages' }, mentions: { name: 'Mentions' }, 'quick-replies': { name: 'QuickReplies' },
  themes: { name: 'Theme' }, 'word-effects': { name: 'WordEffects' }, stickers: { name: 'StickerStore' }, 'data-saver': { name: 'DataSaver' },
  'locked-chats': { name: 'ChatLockedChats' }, 'hidden-chats': { name: 'HiddenChatsSettings' }, blocked: { name: 'BlockedPeople' },
  devices: { name: 'Devices' }, storage: { name: 'Storage' }, encryption: { name: 'EncryptionSetup' }, sounds: { name: 'NotificationsSounds' },
  'read-receipts': { name: 'ReadReceipts' }, settings: { name: 'Settings' }, 'report-problem': { name: 'ReportProblem' }, info: { name: 'OfficialInfo' },
};

/** Paths the Hopenity app opens itself; its other pages exist only on the website. */
const IN_APP = /^\/?$|^\/(home|profile)\/?$|^\/(post|post_id|feels|user|id|page|pages|page-profile|group|groups|contest|chithi|chirkut)\/[^/]/i;

export function officialTarget(link: string | undefined): OfficialTarget | null {
  const raw = (link ?? '').trim();
  const own = /^hopechat:\/\/([a-z][a-z0-9-]*)(?:\/([A-Za-z0-9_-]+))?(?:\?(.*))?$/.exec(raw);
  if (own) {
    const [, key, id, query = ''] = own;
    if (key === 'book' && id) {
      const name = /(?:^|&)name=([^&]*)/.exec(query)?.[1] ?? '';
      let targetName = '';
      try { targetName = decodeURIComponent(name.replace(/\+/g, ' ')); } catch { /* a badly written name: use the fallback */ }
      return { kind: 'screen', name: 'BookCall', params: { targetUserId: id, targetName: targetName || 'Creator' } };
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
  if (host === 'hoppi.live' || (host === 'hopenity.com' && IN_APP.test(path))) return { kind: 'hopenity', app: `hopenity://${host}${rest}`, web: raw };
  return { kind: 'web', web: raw };
}

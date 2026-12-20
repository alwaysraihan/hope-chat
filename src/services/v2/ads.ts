import { createMMKV } from 'react-native-mmkv';
import { V2_MOCKS_ENABLED } from './mockFlag';

/**
 * Adapter for HopeChat 2.0 ads (backend guide section 17). All of it is New on the backend,
 * so every call is MOCK(backend) and returns empty / "not available" when mocks are off.
 * Hiding an advertiser, the limit-ads switch and interests persist on this phone in the
 * 'hc-ads' MMKV instance. Ads never use message content: the only targeting inputs here are
 * the ones in AdWhy.criteria / matched, which the server (or mock) supplies.
 */

export type Ad = {
  adId: string;
  advertiser: { id: string; name: string; logo: string | null; verified: boolean };
  headline: string;
  body: string;
  cta: string;
  whyToken: string;
};
export type AdWhy = { criteria: string[]; matched: string[] };
export type AdPrefs = { limitAds: boolean; interests: string[] };
export type HiddenAdvertiser = { advertiserId: string; name: string; hiddenAt: number };
export type ReportReason = 'scam' | 'impersonation' | 'misleading' | 'unsafe' | 'other';
export const REPORT_REASONS: { key: ReportReason; label: string }[] = [
  { key: 'scam', label: 'It looks like a scam or fake shop' },
  { key: 'impersonation', label: 'It pretends to be a person or HopeChat' },
  { key: 'misleading', label: 'Misleading price or claim' },
  { key: 'unsafe', label: 'Offensive or unsafe' },
  { key: 'other', label: 'Something else' },
];
export type AdResult = { ok: true } | { ok: false; reason: 'not_available' | 'failed' };
const NA: AdResult = { ok: false, reason: 'not_available' };

/* ───────── pure placement rule ───────── */

type RowLike = { pinned?: boolean; isPinned?: boolean; unreadCount?: number; unread?: number | boolean };
export type PlacedItem<T> = { kind: 'chat'; row: T } | { kind: 'ad'; ad: Ad };

const isPriority = (r: RowLike) =>
  !!(r.pinned || r.isPinned || (r.unreadCount ?? 0) > 0 || (typeof r.unread === 'number' ? r.unread > 0 : !!r.unread));

/**
 * Exactly one sponsored row, placed directly below the last pinned or unread chat, never above
 * them. No ad when there is none, or when the list is empty (nothing to be placed below). The ad
 * is its own list item, so it is never inside a personal or group chat.
 */
export function placeSponsored<T extends RowLike>(rows: T[], ad: Ad | null | undefined): PlacedItem<T>[] {
  const items: PlacedItem<T>[] = rows.map(row => ({ kind: 'chat', row }));
  if (!ad || rows.length === 0) return items;
  let last = -1;
  rows.forEach((r, i) => {
    if (isPriority(r)) last = i;
  });
  items.splice(last + 1, 0, { kind: 'ad', ad });
  return items;
}

/* ───────── on-device store ───────── */

type KV = { getString(k: string): string | undefined; set(k: string, v: string): void };
let _kv: KV | null = null;
export function __setStoreForTests(kv: KV | null) {
  _kv = kv;
}
function kv(): KV {
  if (!_kv) _kv = createMMKV({ id: 'hc-ads' }) as unknown as KV;
  return _kv;
}
function read<T>(key: string, fallback: T): T {
  try {
    const s = kv().getString(key);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}
const write = (key: string, v: unknown) => kv().set(key, JSON.stringify(v));

export function getHiddenAdvertisers(): HiddenAdvertiser[] {
  // MOCK(backend): GET /api/v2/ads/hidden (the device list below is the source until it ships)
  return read<HiddenAdvertiser[]>('hidden', []).sort((a, b) => b.hiddenAt - a.hiddenAt);
}
export const isAdvertiserHidden = (id: string) => getHiddenAdvertisers().some(h => h.advertiserId === id);

export function hideAdvertiser(ad: Ad, now = Date.now()): void {
  // MOCK(backend): POST /api/v2/ads/:adId/hide
  const rest = getHiddenAdvertisers().filter(h => h.advertiserId !== ad.advertiser.id);
  write('hidden', [{ advertiserId: ad.advertiser.id, name: ad.advertiser.name, hiddenAt: now }, ...rest]);
}
export function unhideAdvertiser(advertiserId: string): void {
  // MOCK(backend): DELETE /api/v2/ads/hidden/:advertiserId
  write('hidden', getHiddenAdvertisers().filter(h => h.advertiserId !== advertiserId));
}

export function getAdPreferences(): AdPrefs {
  // MOCK(backend): GET /api/v2/me/ad-preferences
  return {
    limitAds: read('limitAds', false),
    interests: read<string[] | null>('interests', null) ?? (V2_MOCKS_ENABLED ? ['Groceries', 'Fashion', 'Street food', 'Mobile phones'] : []),
  };
}
export function setAdPreferences(p: Partial<AdPrefs>): AdPrefs {
  // MOCK(backend): PUT /api/v2/me/ad-preferences { interests, limitAds }
  const next = { ...getAdPreferences(), ...p };
  write('limitAds', next.limitAds);
  write('interests', next.interests);
  return next;
}

/* ───────── ads ───────── */

const SAMPLE_AD: Ad = {
  adId: 'ad-sample-1',
  advertiser: { id: 'adv-taza', name: 'Taza Bazar', logo: null, verified: false },
  headline: 'Fresh sagor kola, ৳ 120 a dozen',
  body: 'Delivered in an hour. Ask us anything on HopeChat.',
  cta: 'Message',
  whyToken: 'sample',
};

// MOCK(backend): GET /api/v2/ads/hopechat/slot -> Ad | null (null when limitAds, minor, or no eligible ad)
export async function getChatListAd(): Promise<Ad | null> {
  if (!V2_MOCKS_ENABLED) return null;
  if (getAdPreferences().limitAds || isAdvertiserHidden(SAMPLE_AD.advertiser.id)) return null;
  return SAMPLE_AD;
}

// MOCK(backend): GET /api/v2/ads/:adId/why -> { criteria, matchedSignals }. Never message content.
export async function getWhyThisAd(_ad: Ad): Promise<AdWhy | null> {
  if (!V2_MOCKS_ENABLED) return null;
  return { criteria: ['Ages 18–44', 'Within 5 km of Dhanmondi', 'Groceries'], matched: ['You are usually near Dhanmondi', 'You shop for groceries on Hoppi'] };
}

// MOCK(backend): POST /api/v2/ads/:adId/report { reason } (the ad is hidden at the same time)
export async function reportAd(ad: Ad, _reason: ReportReason): Promise<AdResult> {
  if (!V2_MOCKS_ENABLED) return NA;
  hideAdvertiser(ad);
  return { ok: true };
}

// MOCK(backend): GET /api/v2/ads/hopechat/business-offers -> Ad[] (read-only Business offers chat in the official area).
// Empty when limitAds is on, the advertiser is hidden, or the server has none. Never inside personal or group chats.
export async function getBusinessOffers(): Promise<Ad[]> {
  if (!V2_MOCKS_ENABLED || getAdPreferences().limitAds) return [];
  const sample: Ad[] = [
    { adId: 'ad-biz-1', advertiser: { id: 'adv-rangpur', name: 'Rangpur Fashion House', logo: null, verified: false }, headline: 'Eid sale: 20% off panjabi', body: 'Free delivery in Dhaka this week.', cta: 'Message', whyToken: 'sample' },
    { adId: 'ad-biz-2', advertiser: { id: 'adv-carepoint', name: 'CarePoint Clinic', logo: null, verified: false }, headline: 'Doctor on call, ৳ 300', body: 'Book a video visit with a registered doctor.', cta: 'Message', whyToken: 'sample' },
  ];
  return sample.filter(a => !isAdvertiserHidden(a.advertiser.id));
}

export type AdChatStart = { ok: true; chatId: string | null; greeting: string; suggested: string } | { ok: false; reason: 'not_available' | 'failed' };
// MOCK(backend): POST /api/v2/ads/:adId/start-chat -> creates/reuses the shop chat, writes the ad card as first message
export async function startAdChat(_ad: Ad): Promise<AdChatStart> {
  if (!V2_MOCKS_ENABLED) return { ok: false, reason: 'not_available' };
  return { ok: true, chatId: null, greeting: 'Ki lagbe bolun, ami help korbo.', suggested: 'Sagor kola ৳ 120 ta ki ajke pabo?' };
}

/* ───────── seller side ───────── */

export type CampaignStatus = 'IN_REVIEW' | 'ACTIVE' | 'PAUSED' | 'ENDED';
export type Campaign = { id: string; name: string; status: CampaignStatus; budgetBdt: number; spendBdt: number; daysLabel: string };
export type AdResults = { reach: number; chats: number; orders: number; spendBdt: number; costPerChat: number | null; budgetBdt: number };
export type NewCampaign = { ageGroups: string[]; productNames: string[]; greeting: string; quickReplies: string[]; totalBudgetBdt: number; days: number };
export type ShopProduct = { id: string; name: string; priceBdt: number };

let sampleCampaigns: Campaign[] = [{ id: 'c1', name: 'Sagor kola ad', status: 'ACTIVE', budgetBdt: 500, spendBdt: 240, daysLabel: 'Live · day 2 of 5' }];

// MOCK(backend): GET /api/v2/ads/hopechat/campaigns
export async function getAdCampaigns(): Promise<Campaign[]> {
  return V2_MOCKS_ENABLED ? sampleCampaigns : [];
}
// MOCK(backend): PATCH /api/v2/ads/hopechat/campaigns/:id { status: 'PAUSED' | 'ACTIVE' }
export async function setAdCampaignStatus(id: string, status: 'PAUSED' | 'ACTIVE'): Promise<AdResult> {
  if (!V2_MOCKS_ENABLED) return NA;
  sampleCampaigns = sampleCampaigns.map(c => (c.id === id ? { ...c, status } : c));
  return { ok: true };
}
// MOCK(backend): GET /api/v2/ads/hopechat/campaigns/:id/results
export async function getAdResults(_id: string): Promise<AdResults | null> {
  return V2_MOCKS_ENABLED ? { reach: 12400, chats: 38, orders: 9, spendBdt: 240, costPerChat: 6.3, budgetBdt: 500 } : null;
}
// MOCK(backend): GET /api/v1/hoppi catalogue via hoppiService.ts (shop products to pick from)
export async function getShopProducts(): Promise<ShopProduct[]> {
  if (!V2_MOCKS_ENABLED) return [];
  return [
    { id: 'p1', name: 'Sagor kola, 1 dozen', priceBdt: 120 },
    { id: 'p2', name: 'Himsagar mango, 1 kg', priceBdt: 160 },
    { id: 'p3', name: 'Green coconut', priceBdt: 60 },
    { id: 'p4', name: 'Mustard honey, 1 kg', priceBdt: 950 },
  ];
}
// MOCK(backend): POST /api/v2/ads/hopechat/campaigns, payment via POST /api/v1/ads/checkout. Goes to review.
export async function createAdCampaign(c: NewCampaign): Promise<AdResult> {
  if (!V2_MOCKS_ENABLED) return NA;
  sampleCampaigns = [{ id: `c${Date.now()}`, name: c.productNames[0] ?? 'New ad', status: 'IN_REVIEW', budgetBdt: c.totalBudgetBdt, spendBdt: 0, daysLabel: 'In review' }, ...sampleCampaigns];
  return { ok: true };
}

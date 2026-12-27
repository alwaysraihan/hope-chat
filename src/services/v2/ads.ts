import { createMMKV } from 'react-native-mmkv';
import { V2_MOCKS_ENABLED } from './mockFlag';
import { v2Request } from './v2Http';

/**
 * HopeChat ads. The sponsored row in the chat list is real: campaigns made in Hopenity's ad manager with the
 * HopeChat placement. Hidden advertisers and the limit-ads switch are kept on this phone ('hc-ads' MMKV).
 * Click-to-chat ads, business offers and the shop's own ad tools below are still MOCK(backend) and are not
 * linked from anywhere. Message content is never an input.
 */

export type Ad = {
  adId: string;
  advertiser: { id: string; name: string; logo: string | null; verified: boolean };
  headline: string;
  body: string;
  cta: string;
  whyToken: string;
  /** The promoted Hopenity post, opened when the campaign has no link of its own. */
  postId: string;
  linkUrl: string | null;
  /** Who the advertiser chose to reach, when the server says so. */
  reach?: string[];
};
export type AdWhy = { criteria: string[]; matched?: string[] };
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

type RowLike = { pinned?: boolean; isPinned?: boolean; unreadCount?: number };
/** An ad and how many rows are above it, other ads not counted. Fixed once placed, so it never jumps while reading. */
export type PlacedAd = { ad: Ad; at: number };
export type PlacedItem<T> = { kind: 'chat'; row: T } | { kind: 'ad'; ad: Ad };

/**
 * Puts the ads among the rows. The first one shows even in a list shorter than its place, then at the end; it never
 * sits above a pinned chat, nor on top of an unread one. Later ads wait until the list is long enough.
 */
export function placeSponsored<T extends RowLike>(rows: T[], ads: PlacedAd[]): PlacedItem<T>[] {
  const items: PlacedItem<T>[] = [];
  if (rows.length === 0) return items;
  const isPinned = (r: T) => !!(r.pinned || r.isPinned);
  const pinned = rows.findIndex(r => !isPinned(r));
  const lowest = pinned < 0 ? rows.length : pinned || ((rows[0].unreadCount ?? 0) > 0 ? 1 : 0);
  let from = 0;
  ads.forEach(({ ad, at }, i) => {
    const place = Math.max(at, lowest);
    if (i > 0 && place > rows.length) return;
    const to = Math.max(from, Math.min(place, rows.length));
    for (; from < to; from++) items.push({ kind: 'chat', row: rows[from] });
    items.push({ kind: 'ad', ad });
  });
  for (; from < rows.length; from++) items.push({ kind: 'chat', row: rows[from] });
  return items;
}

/** Where the next ad goes: the server's gap below the last one, and always below what is on screen, so nothing jumps. */
export const nextAdPlace = (lastAt: number, gap: number, lastVisible: number): number => Math.max(lastAt + gap, lastVisible + 3);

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
  body: 'Delivered in an hour.',
  cta: 'See the post',
  whyToken: 'sample',
  postId: '',
  linkUrl: null,
  reach: ['Dhaka', '18-45'],
};

/** The server's ad as the app shows it, or null when a part it needs is missing. */
export function mapServerAd(d: any): Ad | null {
  const id = String(d?.advertiser?.id ?? '');
  if (!d?.campaignId || !d?.postId || !id) return null;
  const linkUrl = typeof d.linkUrl === 'string' && /^https?:\/\//i.test(d.linkUrl) ? d.linkUrl : null;
  return {
    adId: String(d.campaignId),
    advertiser: { id, name: String(d.advertiser.name || 'Sponsored'), logo: d.advertiser.logo || null, verified: !!d.advertiser.verified },
    headline: String(d.headline || 'See the post'),
    body: String(d.body || ''),
    // The advertiser's button text only fits the advertiser's own link.
    cta: linkUrl ? String(d.ctaLabel || 'Open link') : 'See the post',
    whyToken: '',
    postId: String(d.postId),
    linkUrl,
    reach: String(d.targetSummary || '').split('·').map(t => t.trim()).filter(Boolean),
  };
}

const ids = (list: string[]) => list.filter(id => /^\d+$/.test(id)).slice(0, 50).join(',');

export type NextAd = {
  ad: Ad;
  /** Chats between the previous ad (or the top) and this one. null: a server that only knows one ad per list. */
  gap: number | null;
};

/**
 * GET /api/v1/ads/hopechat?hide=&shown= -> the next ad for the chat list and its place, or 204. `shown` names the
 * advertisers already in the list, so none comes twice. Nothing is asked for when ads are limited.
 */
export async function getChatListAd(shown: string[] = []): Promise<NextAd | null> {
  if (getAdPreferences().limitAds) return null;
  const hide = ids(getHiddenAdvertisers().map(h => h.advertiserId));
  const query = [hide && `hide=${hide}`, ids(shown) && `shown=${ids(shown)}`].filter(Boolean).join('&');
  const r = await v2Request('GET', `/api/v1/ads/hopechat${query ? `?${query}` : ''}`);
  if (V2_MOCKS_ENABLED && r.unavailable) return shown.length || isAdvertiserHidden(SAMPLE_AD.advertiser.id) ? null : { ad: SAMPLE_AD, gap: null };
  const ad = r.ok ? mapServerAd(r.data) : null;
  if (!ad || isAdvertiserHidden(ad.advertiser.id) || shown.includes(ad.advertiser.id)) return null;
  const gap = (r.data as { afterChats?: unknown } | null)?.afterChats;
  return { ad, gap: typeof gap === 'number' && gap >= 0 ? Math.floor(gap) : null };
}

/** Tells the server the ad was really seen or tapped. Best effort: it only affects the advertiser's numbers. */
export async function trackAd(ad: Ad, types: Array<'impression' | 'click'>): Promise<void> {
  if (!ad.postId || types.length === 0) return;
  const now = Date.now();
  const events = types.map(type => ({
    campaignId: ad.adId,
    postId: ad.postId,
    type,
    surface: 'hopechat',
    eventId: `hc-${ad.adId}-${type}-${now}-${Math.random().toString(36).slice(2, 8)}`,
    occurredAt: new Date(now).toISOString(),
  }));
  await v2Request('POST', '/api/v1/ads/events', { events });
}

/** Only what the advertiser chose; the server does not say what matched, so neither do we. */
export async function getWhyThisAd(ad: Ad): Promise<AdWhy | null> {
  return ad.reach?.length ? { criteria: ad.reach } : null;
}

// POST /api/v1/post/:postId/report: the moderation team's normal queue. The ad is hidden on this phone at the same time.
export async function reportAd(ad: Ad, reason: ReportReason): Promise<AdResult> {
  const label = REPORT_REASONS.find(r => r.key === reason)?.label ?? 'Something else';
  if (ad.postId) {
    const r = await v2Request('POST', `/api/v1/post/${encodeURIComponent(ad.postId)}/report`, { reason: label, description: `HopeChat ad ${ad.adId}` });
    if (!r.ok) return { ok: false, reason: 'failed' };
  }
  hideAdvertiser(ad);
  return { ok: true };
}

// MOCK(backend): GET /api/v2/ads/hopechat/business-offers -> Ad[] (read-only Business offers chat in the official area).
// Empty when limitAds is on, the advertiser is hidden, or the server has none. Never inside personal or group chats.
export async function getBusinessOffers(): Promise<Ad[]> {
  if (!V2_MOCKS_ENABLED || getAdPreferences().limitAds) return [];
  const sample: Ad[] = [
    { adId: 'ad-biz-1', advertiser: { id: 'adv-rangpur', name: 'Rangpur Fashion House', logo: null, verified: false }, headline: 'Eid sale: 20% off panjabi', body: 'Free delivery in Dhaka this week.', cta: 'Message', whyToken: 'sample', postId: '', linkUrl: null },
    { adId: 'ad-biz-2', advertiser: { id: 'adv-carepoint', name: 'CarePoint Clinic', logo: null, verified: false }, headline: 'Doctor on call, ৳ 300', body: 'Book a video visit with a registered doctor.', cta: 'Message', whyToken: 'sample', postId: '', linkUrl: null },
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

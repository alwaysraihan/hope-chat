import { V2_MOCKS_ENABLED } from './mockFlag';
import { enc, v2Request, type V2Reply } from './v2Http';

/**
 * Official HopeChat account (backend guide section 1).
 * Screens read official data ONLY through these functions. The getters are
 * synchronous and read a cache; call `refreshOfficial()` (screens do, on open) to
 * fill it from the server. While the endpoints are missing, sample data shows only
 * when V2_MOCKS_ENABLED, otherwise the cache stays empty and `officialAvailable()` is false.
 */

export type OfficialCategory = 'safety' | 'product' | 'offers' | 'tips';

export type OfficialUpdate = {
  id: string;
  /** Day label shown as a divider above the card. */
  day: string;
  category: OfficialCategory;
  kicker: string;
  title: string;
  body: string;
  image?: string;
  /** `image` is then its cover picture. */
  video?: string;
  /** Visual header of the card. */
  hero?: { kind: 'gradient' | 'bar'; colors: [string, string]; emojis?: string[] };
  /** Where `link` goes: officialLinks.ts. */
  action?: { label: string; link?: string };
  reactions: { emoji: string; count: string }[];
};

export type OfficialAccount = {
  id: 'hopechat-official';
  name: string;
  tagline: string;
  verified: true;
  /** Row preview in the chat list. */
  lastPreview: string;
  lastTime: string;
  /** Epoch ms of the newest update (0 when none); used to sort the row among chats. */
  lastAt: number;
  unread: number;
};

export type OfficialPrefs = Record<OfficialCategory, boolean>;

export const OFFICIAL_CATEGORIES: { key: OfficialCategory; title: string; sub: string; locked?: boolean }[] = [
  { key: 'safety', title: 'Safety alerts', sub: 'Scams, fake accounts and account security', locked: true },
  { key: 'product', title: 'New features', sub: 'What is new in HopeChat' },
  { key: 'offers', title: 'Offers and packs', sub: 'Free stickers, themes and promotions' },
  { key: 'tips', title: 'Tips', sub: 'Short how-tos to get more out of chats' },
];

type Cache = { account: OfficialAccount | null; updates: OfficialUpdate[] | null; loaded: boolean };
const cache: Cache = { account: null, updates: null, loaded: false };
let prefs: OfficialPrefs = { safety: true, product: true, offers: true, tips: false };
let muted = false;
const reactionState = new Map<string, Set<string>>();

/** The deployed routes are /api/v2/official; /api/v1/official is tried only if v2 is missing. */
const A = ['/api/v2/official', '/api/v1/official'];
async function tryPaths(method: 'GET' | 'POST' | 'PUT' | 'DELETE', paths: string[], body?: unknown): Promise<V2Reply> {
  let r = await v2Request(method, paths[0], body);
  for (let i = 1; i < paths.length && r.unavailable; i++) r = await v2Request(method, paths[i], body);
  return r;
}

const CAT_COLOR: Record<OfficialCategory, [string, string]> = {
  safety: ['#FF9F0A', '#FF9F0A'], product: ['#FF4E8C', '#7C5CFF'], offers: ['#FFF4DD', '#FFE3EE'], tips: ['#DDEFE8', '#C9E6E1'],
};
const CAT_KICKER: Record<OfficialCategory, string> = { safety: 'Safety', product: 'New', offers: 'Offer', tips: 'Tip' };
const isCat = (c: unknown): c is OfficialCategory => c === 'safety' || c === 'product' || c === 'offers' || c === 'tips';

export function formatCount(n: unknown): string {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '0';
  return v >= 1000 ? `${(Math.round(v / 100) / 10).toString().replace(/\.0$/, '')}K` : String(Math.round(v));
}
function dayLabel(iso: unknown, now = Date.now()): string {
  const t = new Date(String(iso)).getTime();
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const startOf = (x: number) => new Date(new Date(x).setHours(0, 0, 0, 0)).getTime();
  if (startOf(t) === startOf(now)) return `Today ${time}`;
  if (startOf(t) === startOf(now) - 86_400_000) return `Yesterday ${time}`;
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Server update row -> card. Pure. */
export function mapOfficialUpdate(x: any): OfficialUpdate | null {
  if (!x || x.id == null) return null;
  const category: OfficialCategory = isCat(x.category) ? x.category : 'product';
  const https = (v: unknown) => (/^https:\/\//i.test(String(v ?? '')) ? String(v) : undefined);
  return {
    id: String(x.id),
    day: dayLabel(x.createdAt),
    category,
    kicker: String(x.kicker || CAT_KICKER[category]),
    title: String(x.title ?? ''),
    body: String(x.body ?? ''),
    image: https(x.image),
    video: https(x.video),
    // No artwork from the server: a thin colour bar, not an empty coloured block.
    hero: { kind: 'bar', colors: CAT_COLOR[category] },
    action: x.action?.label ? { label: String(x.action.label), link: String(x.action.deepLink ?? '') } : undefined,
    reactions: Array.isArray(x.reactions) ? x.reactions.map((r: any) => ({ emoji: String(r.emoji), count: formatCount(r.count) })) : [],
  };
}
/** Server account row -> chat-list row. Pure. */
export function mapOfficialAccount(x: any): OfficialAccount {
  const t = new Date(String(x?.lastTime ?? x?.lastAt)).getTime();
  return {
    id: 'hopechat-official',
    name: String(x?.name || 'HopeChat'),
    tagline: String(x?.tagline || 'Official updates from the HopeChat team'),
    verified: true,
    lastPreview: String(x?.lastPreview ?? ''),
    lastTime: Number.isFinite(t) ? new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '',
    lastAt: Number.isFinite(t) ? t : 0,
    unread: Math.max(0, Number(x?.unread) || 0),
  };
}

const SAMPLE_ACCOUNT: OfficialAccount = {
  id: 'hopechat-official',
  name: 'HopeChat',
  tagline: 'Official updates from the HopeChat team',
  verified: true,
  lastPreview: 'Safety: Watch out for fake “HopeChat Support”',
  lastTime: '10:00',
  lastAt: Date.now(),
  unread: 0,
};
const EMPTY_ACCOUNT: OfficialAccount = { ...SAMPLE_ACCOUNT, lastPreview: '' };

const listeners = new Set<() => void>();
/** Called whenever the official account's data changes (new update, unsent, read). */
export function onOfficialChanged(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
const changed = () => listeners.forEach(l => { try { l(); } catch { /* a screen's own problem */ } });

/** PUT /official/read: the badge clears at once; the next refresh corrects it if the server refused. */
export function markOfficialRead(): void {
  if (!cache.account || cache.account.unread === 0) return;
  cache.account = { ...cache.account, unread: 0 };
  changed();
  void tryPaths('PUT', [`${A[0]}/read`, `${A[1]}/read`]);
}

/** True when the server really serves the official account (or sample data is on). */
export function officialAvailable(): boolean {
  return cache.account != null || V2_MOCKS_ENABLED;
}

/**
 * GET /api/v1/official/account, /updates, and GET /api/v1/me/official-prefs. Fills the cache; never throws.
 * Returns true when the server answered.
 */
export async function refreshOfficial(): Promise<boolean> {
  const a = await tryPaths('GET', [`${A[0]}/account`, `${A[1]}/account`]);
  if (!a.ok || !a.data) return false;
  cache.account = mapOfficialAccount(a.data);
  if (typeof a.data.muted === 'boolean') muted = a.data.muted;
  const u = await tryPaths('GET', [`${A[0]}/updates`, `${A[1]}/updates`]);
  const rows = Array.isArray(u.data) ? u.data : Array.isArray(u.data?.items) ? u.data.items : null;
  if (u.ok && rows) {
    cache.updates = rows.map(mapOfficialUpdate).filter(Boolean) as OfficialUpdate[];
    for (const x of rows) if (x?.id != null && Array.isArray(x.myReactions)) reactionState.set(String(x.id), new Set(x.myReactions.map(String)));
  }
  const p = await tryPaths('GET', [`${A[0]}/preferences`, '/api/v1/me/official-prefs']);
  const pr = Array.isArray(p.data) ? Object.fromEntries(p.data.map((r: any) => [r.category, r.enabled])) : p.data;
  if (p.ok && pr && typeof pr === 'object') {
    for (const k of Object.keys(prefs) as OfficialCategory[]) if (typeof pr[k] === 'boolean') prefs[k] = pr[k];
    prefs = { ...prefs, safety: true };
  }
  cache.loaded = true;
  changed();
  return true;
}

// GET /api/v1/official/account (pinned system conversation + unread count)
export function getOfficialAccount(): OfficialAccount {
  if (cache.account) return cache.account;
  return V2_MOCKS_ENABLED ? SAMPLE_ACCOUNT : EMPTY_ACCOUNT;
}

const SAMPLE_UPDATES: OfficialUpdate[] = [
  {
    id: 'u1',
    day: 'Mon 30 Nov',
    category: 'product',
    kicker: 'New',
    title: 'Book a call is here',
    body: 'Talk to doctors, teachers and creators on video. Pay from your balance; if they don’t join, you get it all back automatically.',
    hero: { kind: 'gradient', colors: ['#FF4E8C', '#7C5CFF'] },
    action: { label: 'Try Book a call', link: 'hopechat://booking' },
    reactions: [{ emoji: '❤️', count: '1.2K' }, { emoji: '🎉', count: '640' }],
  },
  {
    id: 'u2',
    day: 'Today 10:00 AM',
    category: 'safety',
    kicker: 'Safety',
    title: 'Watch out for fake “HopeChat Support”',
    body: 'Someone is messaging people to “verify” their account. HopeChat never asks for your OTP, bKash PIN or password. Report and block them from the chat.',
    hero: { kind: 'bar', colors: ['#FF9F0A', '#FF9F0A'] },
    action: { label: 'How to report a chat', link: 'hopechat://info' },
    reactions: [{ emoji: '🙏', count: '4.3K' }],
  },
  {
    id: 'u3',
    day: 'Today 10:00 AM',
    category: 'offers',
    kicker: 'Offer',
    title: 'Eid sticker pack, free this week',
    body: 'Add the Eid Mubarak pack before Friday and keep it for good.',
    hero: { kind: 'gradient', colors: ['#FFF4DD', '#FFE3EE'], emojis: ['🌙', '🕌', '🍬'] },
    action: { label: 'Add the pack' },
    reactions: [],
  },
];

// GET /api/v1/official/updates?cursor= (oldest first)
export function getOfficialUpdates(): OfficialUpdate[] {
  if (cache.updates) return cache.updates;
  return V2_MOCKS_ENABLED && !cache.loaded ? SAMPLE_UPDATES : [];
}

function bumpCount(updateId: string, emoji: string, delta: number) {
  const list = cache.updates ?? (V2_MOCKS_ENABLED && !cache.loaded ? (cache.updates = SAMPLE_UPDATES.map(u => ({ ...u }))) : null);
  const u = list?.find(x => x.id === updateId);
  if (!u) return;
  const row = u.reactions.find(r => r.emoji === emoji);
  const raw = row ? parseFloat(row.count) * (/K$/i.test(row.count) ? 1000 : 1) : 0;
  const next = Math.max(0, Math.round(raw + delta));
  u.reactions = row
    ? u.reactions.map(r => (r.emoji === emoji ? { ...r, count: formatCount(next) } : r)).filter(r => r.count !== '0')
    : [...u.reactions, { emoji, count: formatCount(next) }];
}

// POST (add) / DELETE (remove) /api/v1/official/updates/:id/reactions { emoji }: applied at once, undone if the server refuses.
export function toggleOfficialReaction(updateId: string, emoji: string): boolean {
  const set = reactionState.get(updateId) ?? new Set<string>();
  const on = !set.has(emoji);
  if (on) set.add(emoji);
  else set.delete(emoji);
  reactionState.set(updateId, set);
  bumpCount(updateId, emoji, on ? 1 : -1);
  if (cache.account) {
    const path = `/updates/${enc(updateId)}/reactions`;
    void tryPaths(on ? 'POST' : 'DELETE', [`${A[0]}${path}`, `${A[1]}${path}`], { emoji }).then(r => {
      if (r.ok || r.unavailable) return;
      const s = reactionState.get(updateId);
      if (on) s?.delete(emoji); else s?.add(emoji);
      bumpCount(updateId, emoji, on ? -1 : 1);
    });
  }
  return on;
}
export function myOfficialReactions(updateId: string): string[] {
  return [...(reactionState.get(updateId) ?? [])];
}

// GET /api/v1/me/official-prefs
export function getOfficialPrefs(): OfficialPrefs {
  return { ...prefs };
}
// PUT /api/v1/me/official-prefs { category, enabled }; the server rejects safety=false, so it is never sent.
export function setOfficialPref(cat: OfficialCategory, enabled: boolean): OfficialPrefs {
  if (cat === 'safety') return getOfficialPrefs();
  const before = prefs[cat];
  prefs = { ...prefs, [cat]: enabled };
  if (cache.account) {
    void tryPaths('PUT', [`${A[0]}/preferences`, '/api/v1/me/official-prefs'], { category: cat, enabled }).then(r => {
      if (!r.ok && !r.unavailable) prefs = { ...prefs, [cat]: before };
    });
  }
  return getOfficialPrefs();
}
// PUT /api/v1/official/mute { muted }
export function getOfficialMuted(): boolean {
  return muted;
}
export function setOfficialMuted(v: boolean): boolean {
  const before = muted;
  muted = v;
  if (cache.account) {
    void tryPaths('PUT', [`${A[0]}/mute`, `${A[1]}/mute`], { muted: v }).then(r => {
      if (!r.ok && !r.unavailable) muted = before;
    });
  }
  return muted;
}
/** Test hook. */
export function __resetOfficial() {
  cache.account = null; cache.updates = null; cache.loaded = false;
  prefs = { safety: true, product: true, offers: true, tips: false }; muted = false; reactionState.clear();
}

/**
 * Official HopeChat account: mock adapter (HopeChat 2.0 UI).
 * Screens must read official data ONLY through these functions.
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
  /** Visual header of the card. */
  hero?: { kind: 'gradient' | 'bar'; colors: [string, string]; emojis?: string[] };
  action?: { label: string; route?: 'booking' | 'info' };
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
  unread: number;
};

export type OfficialPrefs = Record<OfficialCategory, boolean>;

export const OFFICIAL_CATEGORIES: { key: OfficialCategory; title: string; sub: string; locked?: boolean }[] = [
  { key: 'safety', title: 'Safety alerts', sub: 'Scams, fake accounts and account security', locked: true },
  { key: 'product', title: 'New features', sub: 'What is new in HopeChat' },
  { key: 'offers', title: 'Offers and packs', sub: 'Free stickers, themes and promotions' },
  { key: 'tips', title: 'Tips', sub: 'Short how-tos to get more out of chats' },
];

let prefs: OfficialPrefs = { safety: true, product: true, offers: true, tips: false };
let muted = false;
const reactionState = new Map<string, Set<string>>();

// MOCK(backend): GET /api/v2/official/account (pinned system conversation + unread count)
export function getOfficialAccount(): OfficialAccount {
  return {
    id: 'hopechat-official',
    name: 'HopeChat',
    tagline: 'Official updates from the HopeChat team',
    verified: true,
    lastPreview: 'Safety: Watch out for fake “HopeChat Support”',
    lastTime: '10:00',
    unread: 0,
  };
}

// MOCK(backend): GET /api/v2/official/updates?cursor= (newest last)
export function getOfficialUpdates(): OfficialUpdate[] {
  return [
    {
      id: 'u1',
      day: 'Mon 30 Nov',
      category: 'product',
      kicker: 'New',
      title: 'Book a call is here',
      body: 'Talk to doctors, teachers and creators on video. Pay from your balance; if they don’t join, you get it all back automatically.',
      hero: { kind: 'gradient', colors: ['#FF4E8C', '#7C5CFF'] },
      action: { label: 'Try Book a call', route: 'booking' },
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
      action: { label: 'How to report a chat', route: 'info' },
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
}

// MOCK(backend): POST/DELETE /api/v2/official/updates/:id/reactions {emoji}
export function toggleOfficialReaction(updateId: string, emoji: string): boolean {
  const set = reactionState.get(updateId) ?? new Set<string>();
  const on = !set.has(emoji);
  if (on) set.add(emoji);
  else set.delete(emoji);
  reactionState.set(updateId, set);
  return on;
}
export function myOfficialReactions(updateId: string): string[] {
  return [...(reactionState.get(updateId) ?? [])];
}

// MOCK(backend): GET /api/v2/official/preferences
export function getOfficialPrefs(): OfficialPrefs {
  return { ...prefs };
}
// MOCK(backend): PUT /api/v2/official/preferences {category, enabled}; server rejects safety=false
export function setOfficialPref(cat: OfficialCategory, enabled: boolean): OfficialPrefs {
  if (cat !== 'safety') prefs = { ...prefs, [cat]: enabled };
  return getOfficialPrefs();
}
// MOCK(backend): PUT /api/v2/official/mute {muted}
export function getOfficialMuted(): boolean {
  return muted;
}
export function setOfficialMuted(v: boolean): boolean {
  muted = v;
  return muted;
}

/**
 * Pure helpers for HopeChat 2.0 "More ways to chat" (build guide Phase 6, backend guide §15).
 * Nothing here touches storage or the network, so everything is unit-tested.
 * E2EE rule: scheduling, summaries and search all run on this phone.
 */

import { extractLinks, findRanges, matchesNormalized, searchTokens } from '../search/searchCore';
import { foldedText } from '../search/globalSearch';

/* ───────── Quick times (schedule / remind) ───────── */

export type QuickTime = { key: string; label: string; at: number };

function atHour(base: Date, dayOffset: number, hour: number, min = 0): number {
  const d = new Date(base);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, min, 0, 0);
  return d.getTime();
}

/** Specific times, not "later". Past options are dropped. */
export function scheduleQuickTimes(now: number = Date.now()): QuickTime[] {
  const b = new Date(now);
  const list: QuickTime[] = [
    { key: 'tonight', label: 'Tonight', at: atHour(b, 0, 21) },
    { key: 'tomorrow-morning', label: 'Tomorrow morning', at: atHour(b, 1, 8) },
    { key: 'tomorrow-evening', label: 'Tomorrow evening', at: atHour(b, 1, 18) },
    { key: 'weekend', label: 'Saturday morning', at: nextWeekday(b, 6, 9) },
  ];
  return list.filter(t => t.at > now + 60_000);
}

function nextWeekday(from: Date, dow: number, hour: number): number {
  const d = new Date(from);
  let add = (dow - d.getDay() + 7) % 7;
  if (add === 0 && d.getHours() >= hour) add = 7;
  return atHour(d, add, hour);
}

export function reminderQuickTimes(now: number = Date.now()): QuickTime[] {
  const b = new Date(now);
  const list: QuickTime[] = [
    { key: '1h', label: 'In 1 hour', at: now + 3_600_000 },
    { key: 'tonight', label: 'Tonight', at: atHour(b, 0, 21) },
    { key: 'tomorrow', label: 'Tomorrow morning', at: atHour(b, 1, 9) },
    { key: 'weekend', label: 'Saturday morning', at: nextWeekday(b, 6, 9) },
  ];
  return list.filter(t => t.at > now + 60_000);
}

export function formatWhen(at: number, now: number = Date.now()): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day0 = new Date(now).setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(at).setHours(0, 0, 0, 0) - day0) / 86_400_000);
  if (diff === 0) return `Today, ${time}`;
  if (diff === 1) return `Tomorrow, ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
}

/* ───────── Polls ───────── */

export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 12;

export type PollOption = { id: string; text: string; votes: number; voters?: string[] };
export type PollData = {
  id: string;
  question: string;
  options: PollOption[];
  multiple: boolean;
  anonymous: boolean;
  closesAt: number | null;
  closedAt: number | null;
  myVotes: string[];
  createdByMe: boolean;
};

export function pollTotalVotes(p: PollData): number {
  return p.options.reduce((s, o) => s + o.votes, 0);
}
export function pollPercent(p: PollData, o: PollOption): number {
  const t = pollTotalVotes(p);
  return t === 0 ? 0 : Math.round((o.votes / t) * 100);
}
export function isPollClosed(p: PollData, now: number = Date.now()): boolean {
  return p.closedAt != null || (p.closesAt != null && p.closesAt <= now);
}
export function pollDraftValid(question: string, options: string[]): boolean {
  const filled = options.map(o => o.trim()).filter(Boolean);
  return question.trim().length > 0 && filled.length >= POLL_MIN_OPTIONS && filled.length <= POLL_MAX_OPTIONS;
}
/** Toggle a vote: single choice replaces, multiple adds or removes. */
export function nextVotes(p: PollData, optionId: string): string[] {
  const has = p.myVotes.includes(optionId);
  if (p.multiple) return has ? p.myVotes.filter(v => v !== optionId) : [...p.myVotes, optionId];
  return has ? [] : [optionId];
}
export function pollCloseChoices(now: number = Date.now()): { key: string; label: string; at: number | null }[] {
  return [
    { key: '1h', label: 'In 1 hour', at: now + 3_600_000 },
    { key: '24h', label: 'In 24 hours', at: now + 86_400_000 },
    { key: '3d', label: 'In 3 days', at: now + 3 * 86_400_000 },
    { key: 'never', label: 'Never', at: null },
  ];
}

/* ───────── Mentions ───────── */

export type Member = { id: string; name: string; recent?: boolean };

/** The "@xyz" being typed at the end of the text, or null. */
export function activeMentionQuery(text: string): string | null {
  const m = /(?:^|\s)@([^\s@]*)$/.exec(text);
  return m ? m[1] : null;
}
export function filterMembers(members: Member[], query: string): Member[] {
  const q = query.toLowerCase();
  return members
    .filter(m => m.name.toLowerCase().includes(q))
    .sort((a, b) => Number(!!b.recent) - Number(!!a.recent) || a.name.localeCompare(b.name));
}
export function insertMention(text: string, name: string): string {
  return text.replace(/@([^\s@]*)$/, `@${name} `);
}

/* ───────── Catch up (on-device, extractive, no network) ───────── */

export type CatchUpMessage = { id: string; sender: string; text: string; at: number; mine?: boolean };
export type CatchUpPoint = { text: string; messageId: string };
export type CatchUpSummary = { count: number; people: { name: string; count: number }[]; points: CatchUpPoint[] };

export const CATCH_UP_MIN = 50;

export function shouldOfferCatchUp(unread: number): boolean {
  return unread >= CATCH_UP_MIN;
}

/** Picks questions, links, times and the longest lines: every point links to a real message. */
export function buildCatchUp(messages: CatchUpMessage[], me?: string, maxPoints = 5): CatchUpSummary {
  const counts = new Map<string, number>();
  for (const m of messages) counts.set(m.sender, (counts.get(m.sender) ?? 0) + 1);
  const people = [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  const score = (m: CatchUpMessage) => {
    let s = Math.min(m.text.length, 140) / 140;
    if (m.text.includes('?')) s += 1;
    if (/https?:\/\//.test(m.text)) s += 0.8;
    if (/\b\d{1,2}[:.]\d{2}\b|\b(today|tomorrow|tonight|friday|saturday|sunday|monday|tuesday|wednesday|thursday)\b/i.test(m.text)) s += 1;
    if (me && m.text.includes(`@${me}`)) s += 2;
    return s;
  };
  const points = messages
    .filter(m => m.text.trim().length >= 12)
    .map(m => ({ m, s: score(m) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, maxPoints)
    .sort((a, b) => a.m.at - b.m.at)
    .map(({ m }) => ({ text: `${m.sender}: ${m.text.length > 90 ? `${m.text.slice(0, 87)}...` : m.text}`, messageId: m.id }));
  return { count: messages.length, people: people.slice(0, 4), points };
}

/* ───────── Search (on-device index) ───────── */

export type SearchKind = 'all' | 'photo' | 'link' | 'file' | 'voice';
export type IndexedMessage = {
  id: string;
  sender: string;
  /** Message text; a file's name; empty for a photo, video or voice note. */
  text: string;
  at: number;
  kind: Exclude<SearchKind, 'all'> | 'text';
  /** Set on videos, which are listed with the photos. */
  media?: 'video';
};

export function detectKind(text: string, messageType?: string): IndexedMessage['kind'] {
  const t = (messageType ?? '').toLowerCase();
  if (t.includes('image') || t.includes('video') || t === 'photo') return 'photo';
  if (t.includes('audio') || t.includes('voice')) return 'voice';
  if (t.includes('file') || t === 'document') return 'file';
  if (extractLinks(text).length) return 'link';
  return 'text';
}

export function searchIndex(items: IndexedMessage[], query: string, kind: SearchKind = 'all'): IndexedMessage[] {
  const tokens = searchTokens(query);
  return items
    .filter(m => (kind === 'all' || m.kind === kind) && (tokens.length === 0 ? kind !== 'all' : matchesNormalized(foldedText(m), tokens)))
    .sort((a, b) => b.at - a.at);
}

/** Split text into [before, match, after] pieces for highlighting. */
export function highlightParts(text: string, query: string): { text: string; match: boolean }[] {
  const out: { text: string; match: boolean }[] = [];
  let i = 0;
  for (const [s, e] of findRanges(text, query)) {
    if (s > i) out.push({ text: text.slice(i, s), match: false });
    out.push({ text: text.slice(s, e), match: true });
    i = e;
  }
  if (i < text.length || !out.length) out.push({ text: text.slice(i), match: false });
  return out;
}

/* ───────── Data saver ───────── */

export type FetchMode = 'always' | 'wifi' | 'ask';
export type DataSaverSettings = { enabled: boolean; photos: FetchMode; videos: FetchMode; voice: FetchMode; files: FetchMode };
export const DEFAULT_DATA_SAVER: DataSaverSettings = { enabled: false, photos: 'wifi', videos: 'ask', voice: 'wifi', files: 'ask' };

export function shouldAutoDownload(kind: keyof Omit<DataSaverSettings, 'enabled'>, isWifi: boolean, s: DataSaverSettings): boolean {
  if (!s.enabled) return true;
  const m = s[kind];
  return m === 'always' || (m === 'wifi' && isWifi);
}

/**
 * One shared gate for auto-download: a single settings snapshot + a single Wi-Fi flag,
 * so hundreds of bubbles read plain values instead of each hitting storage/NetInfo.
 * `get(kind)` returns a boolean (stable for useSyncExternalStore); listeners fire only
 * when the settings or the Wi-Fi state really change.
 */
export function createDownloadGate(load: () => DataSaverSettings) {
  let settings = load();
  let wifi = false;
  const subs = new Set<() => void>();
  const emit = () => subs.forEach(f => f());
  return {
    get: (kind: keyof Omit<DataSaverSettings, 'enabled'>) => shouldAutoDownload(kind, wifi, settings),
    setWifi(v: boolean) { if (v !== wifi) { wifi = v; emit(); } },
    reload() { settings = load(); emit(); },
    set(s: DataSaverSettings) { settings = s; emit(); },
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
    size: () => subs.size,
  };
}

/* ───────── Quick replies ───────── */

export const QUICK_REPLY_LIMIT = 10;
export const DEFAULT_QUICK_REPLIES = ['Ekhon namaz porbo, pore call dibo', 'Meeting e achhi, pore bolchi', 'Ok, dhonnobad', 'Ami ekhon busy, pore kotha boli'];

const OLD_NAMAZ_REPLY = 'Namaz porchhi, pore call dibo';

/** Swap the old, wrong default for the new one. Only an exact, untouched copy: anything the user edited stays. */
export function migrateQuickReplies(list: string[]): string[] {
  const next = DEFAULT_QUICK_REPLIES[0];
  if (!list.includes(OLD_NAMAZ_REPLY)) return list;
  if (list.includes(next)) return list.filter(s => s !== OLD_NAMAZ_REPLY);
  return list.map(s => (s === OLD_NAMAZ_REPLY ? next : s));
}

export function cleanQuickReplies(list: string[]): string[] {
  return list.map(s => s.trim()).filter(Boolean).slice(0, QUICK_REPLY_LIMIT);
}

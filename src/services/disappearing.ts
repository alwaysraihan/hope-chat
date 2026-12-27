/**
 * Disappearing messages, kept in step on both sides of a chat.
 *
 * Changing the timer sends a TIMER MESSAGE into the chat, encrypted like any
 * other message (the server cannot read the setting). Every device that loads
 * the chat applies the newest timer message it sees, so both phones agree
 * without any server state, and the message itself renders as the system line
 * ("You set disappearing messages to 24 hours"). Apps that predate this show
 * its readable text ("⏱ Disappearing messages: 24 hours").
 *
 * A timer applies only to messages sent AFTER it was set (`since`), as the
 * settings screen promises, and a message keeps the timer it was sent under:
 * changing or turning off the timer does not bring earlier ones back. The phones
 * hide them, and forget their text (e2ee/archive.ts). The server deletes them too:
 * in newer (v2) chats by the chat's own setting, in older (v1) chats by the time
 * the sending app gives with each message. Messages sent to an older chat by an
 * app that predates this are only hidden.
 *
 * Chats are named "v1:<id>" or "v2:<id>" here (`timerKey`): their ids collide.
 */
import { createMMKV, type MMKV } from 'react-native-mmkv';

/** Invisible separator + stopwatch: typed text cannot match by accident. */
export const TIMER_MARKER = '\u2063⏱ ';
const PREFIX = `${TIMER_MARKER}Disappearing messages: `;

export const timerKey = (chatId: string | number | null | undefined, v2: boolean): string =>
  chatId == null || chatId === '' ? '' : `${v2 ? 'v2' : 'v1'}:${chatId}`;
/** What versions before `timerKey` stored: nobody can say which of the two chats it was. */
const oldKey = (key: string) => key.replace(/^v[12]:/, '');

/** Emitted with the chat id when a chat's timer changes on this device. */
export const DISAPPEARING_CHANGED_EVENT = 'hopechat:disappearing_changed';

export const TIMER_OPTIONS = [0, 86_400, 604_800, 7_776_000] as const;

export function timerLabel(seconds: number, lang: string = 'en'): string {
  const bn = lang === 'bn';
  if (seconds <= 0) return bn ? 'বন্ধ' : 'off';
  if (seconds % 86_400 === 0) {
    const d = seconds / 86_400;
    if (d === 1) return bn ? '২৪ ঘণ্টা' : '24 hours';
    if (d === 7) return bn ? '৭ দিন' : '7 days';
    if (d === 90) return bn ? '৯০ দিন' : '90 days';
    return bn ? `${d} দিন` : `${d} days`;
  }
  if (seconds % 3600 === 0) return bn ? `${seconds / 3600} ঘণ্টা` : `${seconds / 3600} hours`;
  return bn ? `${Math.round(seconds / 60)} মিনিট` : `${Math.round(seconds / 60)} minutes`;
}

/** The plaintext of a timer message. Seconds travel in brackets for exact parsing. */
export function buildTimerText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${PREFIX}${timerLabel(s)} [${s}]`;
}

/** Seconds if this plaintext is a timer message, else null. */
export function parseTimerText(text: unknown): number | null {
  if (typeof text !== 'string' || !text.startsWith(PREFIX)) return null;
  const m = /\[(\d{1,9})\]\s*$/.exec(text);
  if (!m) return null;
  return Number(m[1]);
}

/** The system line for a timer message. */
export function timerSystemLine(seconds: number, byMe: boolean, name: string, lang: string = 'en'): string {
  const who = byMe ? (lang === 'bn' ? 'আপনি' : 'You') : name || (lang === 'bn' ? 'কেউ' : 'Someone');
  if (lang === 'bn') {
    return seconds <= 0
      ? `${who} অদৃশ্য মেসেজ বন্ধ করেছেন`
      : `${who} অদৃশ্য মেসেজ ${timerLabel(seconds, 'bn')} সেট করেছেন`;
  }
  return seconds <= 0
    ? `${who} turned off disappearing messages`
    : `${who} set disappearing messages to ${timerLabel(seconds)}`;
}

type TimerChange = { seconds: number; since: number };
/** `history` = every change seen (oldest first), when there has been more than one. */
export type ChatTimer = TimerChange & { history?: TimerChange[] };
const MAX_HISTORY = 50;

let _store: MMKV | null = null;
function store(): MMKV {
  if (!_store) _store = createMMKV({ id: 'hopechat-disappearing-v1' });
  return _store;
}

/** For tests. */
export function __setDisappearingStoreForTests(s: MMKV | null): void {
  _store = s;
}

/** The synced timer of a chat (from the newest timer message seen), or null if none. */
export function readChatTimer(chatId: string | null | undefined): ChatTimer | null {
  return chatId ? readOwnTimer(chatId) ?? (oldKey(chatId) !== chatId ? readOwnTimer(oldKey(chatId)) : null) : null;
}
/** Only what a timer message in this very chat said. Deleting anything needs this one. */
export function readOwnTimer(chatId: string): ChatTimer | null {
  try {
    const raw = store().getString(`t:${chatId}`);
    if (!raw) return null;
    const v = JSON.parse(raw) as ChatTimer;
    return typeof v?.seconds === 'number' && typeof v?.since === 'number' ? v : null;
  } catch {
    return null;
  }
}

function readTimerHistory(chatId: string): TimerChange[] {
  try {
    const raw = store().getString(`h:${chatId}`);
    const v = raw ? (JSON.parse(raw) as TimerChange[]) : null;
    if (Array.isArray(v) && v.length > 0) return v;
  } catch {
    /* fall back to the current timer */
  }
  const cur = readOwnTimer(chatId);
  return cur ? [cur] : [];
}

/** The old, unnamed setting holds this very timer message: it was this chat's, so it moves over with its history. */
function claimOldTimer(chatId: string, sentAt: number): void {
  const old = oldKey(chatId);
  if (old === chatId || readOwnTimer(chatId)) return;
  const history = readTimerHistory(old);
  if (!history.some(h => h.since === sentAt)) return;
  store().set(`h:${chatId}`, JSON.stringify(history));
  store().set(`t:${chatId}`, JSON.stringify(history[history.length - 1]));
  store().remove(`h:${old}`);
  store().remove(`t:${old}`);
  savedListener?.(chatId);
}

// ── In the backup, so a new phone hides what has disappeared from the first moment ──

let savedListener: ((chatId: string) => void) | null = null;
export function onTimerSaved(listener: ((chatId: string) => void) | null): void {
  savedListener = listener;
}
export function allTimerKeys(): string[] {
  try {
    return store().getAllKeys().filter(k => /^h:v[12]:/.test(k)).map(k => k.slice(2));
  } catch {
    return [];
  }
}
export function readTimerBackup(chatId: string): string | null {
  const history = readTimerHistory(chatId);
  return history.length ? JSON.stringify(history) : null;
}
/** Another person signs in on this phone. */
export function clearTimers(): void {
  store().clearAll();
}
export function restoreTimerBackup(chatId: string, text: string): void {
  try {
    for (const h of JSON.parse(text) as TimerChange[]) {
      if (typeof h?.seconds === 'number' && typeof h?.since === 'number') applyTimerMessage(chatId, h.seconds, h.since);
    }
  } catch {
    /* the chat's own timer messages say it again */
  }
}

/**
 * Record a timer message. Only a NEWER one replaces what we have, so loading
 * old history (or the two phones seeing messages in a different order) cannot
 * roll the setting back. Older ones are still remembered, for the messages sent
 * while they were in force. Returns true if the current timer changed.
 */
export function applyTimerMessage(chatId: string, seconds: number, sentAt: number): boolean {
  if (!chatId || !Number.isFinite(sentAt)) return false;
  claimOldTimer(chatId, sentAt);
  const cur = readOwnTimer(chatId);
  const next = { seconds: Math.max(0, seconds), since: sentAt };
  try {
    const history = readTimerHistory(chatId);
    if (!history.some(h => h.since === sentAt)) {
      const all = [...history, next].sort((a, b) => a.since - b.since).slice(-MAX_HISTORY);
      store().set(`h:${chatId}`, JSON.stringify(all));
      savedListener?.(chatId);
    }
    if (cur && cur.since >= sentAt) return false;
    store().set(`t:${chatId}`, JSON.stringify(next));
  } catch {
    return false;
  }
  return true;
}

/**
 * The timer in force for a chat. The synced per-chat timer wins; with none, an
 * older per-chat local setting or the global default (local to this phone). A
 * timer that is now off is still returned (seconds 0) while earlier messages
 * are covered by it.
 */
export function effectiveTimer(
  chatId: string | null | undefined,
  legacy: { seconds: number; since: number } | null,
): ChatTimer | null {
  const synced = readChatTimer(chatId);
  if (synced) {
    const own = readOwnTimer(String(chatId));
    const history = readTimerHistory(own ? String(chatId) : oldKey(String(chatId)));
    if (!history.some(h => h.seconds > 0)) return null;
    return history.length > 1 ? { ...synced, history } : synced;
  }
  return legacy && legacy.seconds > 0 ? legacy : null;
}

/** Lifetime in seconds of a message sent at `sentAt`; 0 = it stays. */
function lifetimeOf(sentAt: number, timer: ChatTimer): number {
  const changes = timer.history ?? [timer];
  for (let i = changes.length - 1; i >= 0; i--) {
    if (sentAt >= changes[i]!.since) return Math.max(0, changes[i]!.seconds);
  }
  return 0; // sent before the first timer
}

/** When a message sent at `sentAt` disappears, or null when it stays. */
export function goneAt(sentAt: number, timer: ChatTimer | null): number | null {
  const seconds = timer && Number.isFinite(sentAt) ? lifetimeOf(sentAt, timer) : 0;
  return seconds > 0 ? sentAt + seconds * 1000 : null;
}

/** Whether a message sent at `sentAt` has disappeared under `timer`. */
export function isExpired(sentAt: number, timer: ChatTimer | null, now: number = Date.now()): boolean {
  if (!timer || !Number.isFinite(sentAt)) return false;
  const seconds = lifetimeOf(sentAt, timer);
  return seconds > 0 && now - sentAt > seconds * 1000;
}

/** When the next message under `timer` will expire (ms from now), for one wake-up timer. */
export function nextExpiryInMs(sentTimes: number[], timer: ChatTimer | null, now: number = Date.now()): number | null {
  if (!timer) return null;
  let soonest: number | null = null;
  for (const t of sentTimes) {
    if (!Number.isFinite(t)) continue;
    const seconds = lifetimeOf(t, timer);
    if (seconds <= 0) continue;
    const left = t + seconds * 1000 - now;
    if (left > 0 && (soonest == null || left < soonest)) soonest = left;
  }
  return soonest;
}

export const DISAPPEARED_PREVIEW = '⏱ Message disappeared';

/**
 * Chat-list preview for a chat's last message: a timer message reads as its
 * readable line (and is applied, so the list keeps both phones in step too),
 * and a message whose time is up is not shown.
 */
export function disappearingPreview(
  chatId: string,
  content: unknown,
  sentAt: number,
  legacy: { seconds: number; since: number } | null,
  now: number = Date.now(),
): unknown {
  const timerSeconds = parseTimerText(content);
  if (timerSeconds != null) {
    if (Number.isFinite(sentAt)) applyTimerMessage(chatId, timerSeconds, sentAt);
    return timerSeconds > 0
      ? `⏱ Disappearing messages: ${timerLabel(timerSeconds)}`
      : '⏱ Disappearing messages: off';
  }
  if (isExpired(sentAt, effectiveTimer(chatId, legacy), now)) return DISAPPEARED_PREVIEW;
  return content;
}

/** A timer message as plain readable text (notifications, copy). */
export function readableTimerText(text: string): string {
  const seconds = parseTimerText(text);
  if (seconds == null) return text;
  return seconds > 0 ? `⏱ Disappearing messages: ${timerLabel(seconds)}` : '⏱ Disappearing messages: off';
}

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
 * settings screen promises. Messages are hidden on the phones; the server still
 * keeps its encrypted copy — the copy in the app must not claim otherwise.
 */
import { createMMKV, type MMKV } from 'react-native-mmkv';

/** Invisible separator + stopwatch: typed text cannot match by accident. */
export const TIMER_MARKER = '\u2063⏱ ';
const PREFIX = `${TIMER_MARKER}Disappearing messages: `;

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

export type ChatTimer = { seconds: number; since: number };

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
  if (!chatId) return null;
  try {
    const raw = store().getString(`t:${chatId}`);
    if (!raw) return null;
    const v = JSON.parse(raw) as ChatTimer;
    return typeof v?.seconds === 'number' && typeof v?.since === 'number' ? v : null;
  } catch {
    return null;
  }
}

/**
 * Record a timer message. Only a NEWER one replaces what we have, so loading
 * old history (or the two phones seeing messages in a different order) cannot
 * roll the setting back. Returns true if the stored timer changed.
 */
export function applyTimerMessage(chatId: string, seconds: number, sentAt: number): boolean {
  if (!chatId || !Number.isFinite(sentAt)) return false;
  const cur = readChatTimer(chatId);
  if (cur && cur.since >= sentAt) return false;
  try {
    store().set(`t:${chatId}`, JSON.stringify({ seconds: Math.max(0, seconds), since: sentAt }));
  } catch {
    return false;
  }
  return true;
}

/**
 * The timer in force for a chat. The synced per-chat timer wins; with none, an
 * older per-chat local setting or the global default (local to this phone).
 */
export function effectiveTimer(
  chatId: string | null | undefined,
  legacy: { seconds: number; since: number } | null,
): ChatTimer | null {
  const synced = readChatTimer(chatId);
  if (synced) return synced.seconds > 0 ? synced : null;
  return legacy && legacy.seconds > 0 ? legacy : null;
}

/** Whether a message sent at `sentAt` has disappeared under `timer`. */
export function isExpired(sentAt: number, timer: ChatTimer | null, now: number = Date.now()): boolean {
  if (!timer || timer.seconds <= 0 || !Number.isFinite(sentAt)) return false;
  if (sentAt < timer.since) return false; // sent before the timer: stays
  return now - sentAt > timer.seconds * 1000;
}

/** When the next message under `timer` will expire (ms from now), for one wake-up timer. */
export function nextExpiryInMs(sentTimes: number[], timer: ChatTimer | null, now: number = Date.now()): number | null {
  if (!timer || timer.seconds <= 0) return null;
  let soonest: number | null = null;
  for (const t of sentTimes) {
    if (!Number.isFinite(t) || t < timer.since) continue;
    const left = t + timer.seconds * 1000 - now;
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

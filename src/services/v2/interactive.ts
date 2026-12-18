import { createMMKV } from 'react-native-mmkv';
import { V2_MOCKS_ENABLED } from './mockFlag';
import {
  CatchUpMessage, CatchUpSummary, DataSaverSettings, DEFAULT_DATA_SAVER, DEFAULT_QUICK_REPLIES, IndexedMessage,
  Member, PollData, SearchKind, buildCatchUp, cleanQuickReplies, searchIndex, QUICK_REPLY_LIMIT,
} from './interactiveCore';

export * from './interactiveCore';

/**
 * Adapter for HopeChat 2.0 "More ways to chat". Everything that touches message text
 * stays on this phone (backend guide §15): the scheduled queue, saved messages,
 * reminders, quick replies, the search index and the catch-up summary live in the
 * 'hc-interactive' store. Features the backend or an engine does not provide yet
 * report an honest "not available" state and never fake success.
 */

let _kv: ReturnType<typeof createMMKV> | null = null;
function kv() {
  if (!_kv) _kv = createMMKV({ id: 'hc-interactive' });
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
function write(key: string, value: unknown) {
  kv().set(key, JSON.stringify(value));
}
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/* ───────── Scheduled messages (device-side, backend guide §15.2) ───────── */

export const SCHEDULE_LIMIT = 50;
export type ScheduledMessage = { id: string; chatId: string; chatName: string; text: string; sendAt: number; createdAt: number };
/** The honest line to show under every scheduled message. */
export const SCHEDULE_NOTE = 'Sends from this phone when the time comes. If your phone is off, it sends when it is next online.';

export function listScheduled(): ScheduledMessage[] {
  return read<ScheduledMessage[]>('scheduled', []).sort((a, b) => a.sendAt - b.sendAt);
}
export function addScheduled(m: Omit<ScheduledMessage, 'id' | 'createdAt'>): ScheduledMessage | null {
  const all = listScheduled();
  if (all.length >= SCHEDULE_LIMIT || !m.text.trim()) return null;
  const item = { ...m, id: uid(), createdAt: Date.now() };
  write('scheduled', [...all, item]);
  return item;
}
export function updateScheduled(id: string, patch: Partial<Pick<ScheduledMessage, 'text' | 'sendAt'>>) {
  write('scheduled', listScheduled().map(s => (s.id === id ? { ...s, ...patch } : s)));
}
export function removeScheduled(id: string) {
  write('scheduled', listScheduled().filter(s => s.id !== id));
}
/** Items whose time has come. The lead's sender calls this on app open/foreground, encrypts at send time, then removeScheduled(id). */
export function dueScheduled(now: number = Date.now()): ScheduledMessage[] {
  return listScheduled().filter(s => s.sendAt <= now);
}

/* ───────── Saved messages (device-side, §15.6) ───────── */

export type SavedKind = 'text' | 'photo' | 'link' | 'file' | 'voice';
export type SavedMessage = { id: string; chatId: string; chatName: string; messageId: string; sender: string; text: string; kind: SavedKind; savedAt: number };

export function listSaved(): SavedMessage[] {
  return read<SavedMessage[]>('saved', []).sort((a, b) => b.savedAt - a.savedAt);
}
export function isSaved(chatId: string, messageId: string): boolean {
  return listSaved().some(s => s.chatId === chatId && s.messageId === messageId);
}
export function saveMessage(m: Omit<SavedMessage, 'id' | 'savedAt'>) {
  if (isSaved(m.chatId, m.messageId)) return;
  write('saved', [...listSaved(), { ...m, id: `${m.chatId}:${m.messageId}`, savedAt: Date.now() }]);
}
export function unsaveMessage(chatId: string, messageId: string) {
  write('saved', listSaved().filter(s => !(s.chatId === chatId && s.messageId === messageId)));
}
export function restoreSaved(item: SavedMessage) {
  if (!isSaved(item.chatId, item.messageId)) write('saved', [...listSaved(), item]);
}

/* ───────── Reminders (device-side, §15.7) ───────── */

export type Reminder = { id: string; chatId: string; chatName: string; messageId: string; preview: string; remindAt: number; doneAt?: number };
export function listReminders(): Reminder[] {
  return read<Reminder[]>('reminders', []).sort((a, b) => a.remindAt - b.remindAt);
}
export function addReminder(r: Omit<Reminder, 'id' | 'doneAt'>): Reminder {
  const item = { ...r, id: uid() };
  write('reminders', [...listReminders(), item]);
  // MOCK(backend): POST /api/v2/me/reminders { chatId, messageId, remindAt } for multi-device push; local only for now.
  return item;
}
export function snoozeReminder(id: string, ms = 3_600_000) {
  write('reminders', listReminders().map(r => (r.id === id ? { ...r, remindAt: Date.now() + ms, doneAt: undefined } : r)));
}
export function completeReminder(id: string) {
  write('reminders', listReminders().map(r => (r.id === id ? { ...r, doneAt: Date.now() } : r)));
}
export function removeReminder(id: string) {
  write('reminders', listReminders().filter(r => r.id !== id));
}

/* ───────── Quick replies (local, §15.11) ───────── */

export function getQuickReplies(): string[] {
  return read<string[]>('quick', DEFAULT_QUICK_REPLIES);
}
export function setQuickReplies(list: string[]) {
  write('quick', cleanQuickReplies(list));
}
export { QUICK_REPLY_LIMIT };

/* ───────── Data saver (local, §15.11) ───────── */

export function getDataSaver(): DataSaverSettings {
  return { ...DEFAULT_DATA_SAVER, ...read<Partial<DataSaverSettings>>('datasaver', {}) };
}
export function setDataSaver(s: DataSaverSettings) {
  write('datasaver', s);
}

/* ───────── Per-chat translation setting (local) ───────── */

export type TranslateMode = 'off' | 'tap' | 'auto';
export function getChatTranslate(chatId: string): { mode: TranslateMode; to: 'bn' | 'en' } {
  return read(`translate:${chatId}`, { mode: 'off' as TranslateMode, to: 'bn' as const });
}
export function setChatTranslate(chatId: string, v: { mode: TranslateMode; to: 'bn' | 'en' }) {
  write(`translate:${chatId}`, v);
}

/* ───────── Search index (on the device, §15.9) ───────── */

const INDEX_CAP = 1500;
/** Call with messages as they are decrypted/opened. Only this phone's index is ever searched. */
export function indexMessages(chatId: string, msgs: IndexedMessage[]) {
  const byId = new Map(read<IndexedMessage[]>(`idx:${chatId}`, []).map(m => [m.id, m]));
  for (const m of msgs) byId.set(m.id, m);
  const all = [...byId.values()].sort((a, b) => b.at - a.at).slice(0, INDEX_CAP);
  write(`idx:${chatId}`, all);
}
export function searchChat(chatId: string, query: string, kind: SearchKind = 'all'): IndexedMessage[] {
  const items = read<IndexedMessage[]>(`idx:${chatId}`, []);
  if (items.length === 0 && V2_MOCKS_ENABLED) {
    // MOCK(backend): sample hits only. Real data comes from indexMessages(); media filters can use GET /api/v2/chats/:chatId/media?kind=
    return searchIndex(SAMPLE_INDEX, query, kind);
  }
  return searchIndex(items, query, kind);
}
const SAMPLE_INDEX: IndexedMessage[] = [
  { id: 's1', sender: 'Rafi', text: 'Reunion er plan ta Friday te final kori?', at: Date.now() - 86_400_000, kind: 'text' },
  { id: 's2', sender: 'Sadia', text: 'https://example.com/picnic', at: Date.now() - 2 * 86_400_000, kind: 'link' },
  { id: 's3', sender: 'Rafi', text: 'Photo', at: Date.now() - 3 * 86_400_000, kind: 'photo' },
];

/* ───────── Catch up (on-device, §15.10) ───────── */

export function catchUpFor(messages: CatchUpMessage[], me?: string): CatchUpSummary {
  return buildCatchUp(messages, me);
}

/* ───────── Mentions (§15.5) ───────── */

export type MentionItem = { id: string; chatId: string; chatName: string; sender: string; text: string; at: number };
// MOCK(backend): GET /api/v2/chats/:chatId/mentions and unreadMentions in GET /api/v2/chats
export async function getMentions(_chatId?: string): Promise<MentionItem[]> {
  if (!V2_MOCKS_ENABLED) return [];
  return [{ id: 'm1', chatId: 'c1', chatName: 'Friends', sender: 'Rafi Hasan', text: '@Me Friday te ashbi to?', at: Date.now() - 3_600_000 }];
}
// MOCK(backend): members come from the chat's participant list; sample only.
export function sampleMembers(): Member[] {
  if (!V2_MOCKS_ENABLED) return [];
  return [{ id: 'u1', name: 'Sadia Islam', recent: true }, { id: 'u2', name: 'Rafi Hasan' }, { id: 'u3', name: 'Nila Akter' }];
}

/* ───────── Polls (§15.1: no endpoint yet) ───────── */

export type PollDraft = { question: string; options: string[]; multiple: boolean; anonymous: boolean; closesAt: number | null };
export type AdapterResult = { ok: true } | { ok: false; reason: 'unavailable' };
export const POLLS_NOT_AVAILABLE = 'Polls are not available on this build yet.';

export function pollsAvailable(): boolean {
  // Needs POST /api/v2/chats/:chatId/polls (backend guide §15.1). Sample only while mocks are on.
  return V2_MOCKS_ENABLED;
}
// MOCK(backend): POST /api/v2/chats/:chatId/polls { options[], multiple, anonymous, closesAt }
export async function createPoll(_chatId: string, _d: PollDraft): Promise<AdapterResult> {
  return pollsAvailable() ? { ok: true } : { ok: false, reason: 'unavailable' };
}
// MOCK(backend): PUT /api/v2/chats/:chatId/polls/:pollId/vote { optionIds }
export async function votePoll(_chatId: string, _pollId: string, _optionIds: string[]): Promise<AdapterResult> {
  return pollsAvailable() ? { ok: true } : { ok: false, reason: 'unavailable' };
}
// MOCK(backend): POST /api/v2/chats/:chatId/polls/:pollId/close
export async function closePoll(_chatId: string, _pollId: string): Promise<AdapterResult> {
  return pollsAvailable() ? { ok: true } : { ok: false, reason: 'unavailable' };
}
// MOCK(backend): GET /api/v2/chats/:chatId/polls/:pollId
export function samplePoll(): PollData | null {
  if (!V2_MOCKS_ENABLED) return null;
  return {
    id: 'p1', question: 'Reunion kobe?', multiple: false, anonymous: true, closesAt: Date.now() + 86_400_000, closedAt: null, myVotes: [], createdByMe: true,
    options: [{ id: 'a', text: 'Friday', votes: 5 }, { id: 'b', text: 'Saturday', votes: 8 }, { id: 'c', text: 'Next week', votes: 2 }],
  };
}

/* ───────── Translation and voice transcripts (device engine, §15.3 and §15.4) ───────── */

/** No on-device translation or speech-to-text engine ships in this build. */
export function translationAvailable(): boolean {
  return V2_MOCKS_ENABLED;
}
export const TRANSLATION_NOT_AVAILABLE = 'Translation is not available yet. Message text is never sent to a translation service.';
// MOCK(backend): on-device translation pack (about 38 MB); no endpoint. Sample text only.
export async function translateText(text: string, _to: 'bn' | 'en'): Promise<string | null> {
  return V2_MOCKS_ENABLED ? `[sample translation] ${text}` : null;
}
export function transcriptAvailable(): boolean {
  return V2_MOCKS_ENABLED;
}
export const TRANSCRIPT_NOT_AVAILABLE = 'Transcripts are not available yet.';
// MOCK(backend): on-device speech-to-text, or transcript attached by the sender inside the message payload
export async function transcribeVoice(_uri: string): Promise<string | null> {
  return V2_MOCKS_ENABLED ? 'Sample transcript: ami pouchhe gechi, ek ghontar moddhe dekha hobe.' : null;
}

/* ───────── Live location (§15.8) ───────── */

export const LIVE_LOCATION_NOT_AVAILABLE = 'Location is not available right now.';
export const liveLocationAvailable = (): boolean => true;

export type Coords = { lat: number; lng: number; accuracy?: number };
export type LivePlan = { id: '15m' | '1h' | '8h'; label: string; ms: number };
export const LIVE_PLANS: LivePlan[] = [
  { id: '15m', label: '15 minutes', ms: 15 * 60 * 1000 },
  { id: '1h', label: '1 hour', ms: 60 * 60 * 1000 },
  { id: '8h', label: '8 hours', ms: 8 * 60 * 60 * 1000 },
];

const fix = (n: number) => n.toFixed(5);
export const formatCoords = (c: Coords): string => `${fix(c.lat)}, ${fix(c.lng)}`;
/** Apple Maps link: opens in any browser or Maps. Used in the chat text. */
export const mapsWebUrl = (c: Coords): string => `https://maps.apple.com/?ll=${fix(c.lat)},${fix(c.lng)}`;
/** The plain text a location is sent as (there is no location message kind). */
export const locationMessageText = (c: Coords): string => `\u{1F4CD} Location: ${mapsWebUrl(c)}`;
/** Native maps deep link: Apple Maps on iOS, geo: on Android. */
export function nativeMapsUrl(c: Coords, os: string): string {
  return os === 'android' ? `geo:${fix(c.lat)},${fix(c.lng)}?q=${fix(c.lat)},${fix(c.lng)}` : mapsWebUrl(c);
}

type Geo = typeof import('@react-native-community/geolocation').default;
const geo = (): Geo => require('@react-native-community/geolocation').default;

/** Asks for permission (the system prompt shows once). 'denied' includes "blocked in Settings". */
export function requestLocationPermission(): Promise<'granted' | 'denied'> {
  return new Promise(resolve => {
    try {
      geo().requestAuthorization(() => resolve('granted'), () => resolve('denied'));
    } catch {
      resolve('denied');
    }
  });
}
const toCoords = (p: { coords: { latitude: number; longitude: number; accuracy?: number } }): Coords => ({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy });
const GEO_OPTS = { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 };

export function getCurrentCoords(): Promise<Coords> {
  return new Promise((resolve, reject) => {
    geo().getCurrentPosition(p => resolve(toCoords(p)), e => reject(e), GEO_OPTS);
  });
}
/** Watches the position until `ms` pass or stop() is called. Nothing leaves the device from here. */
export function startLiveWatch(ms: number, onPosition: (c: Coords) => void, onEnd: (why: 'expired' | 'stopped' | 'error') => void): { stop: () => void } {
  let done = false;
  const g = geo();
  const id = g.watchPosition(p => !done && onPosition(toCoords(p)), () => finish('error'), { ...GEO_OPTS, distanceFilter: 10 });
  const timer = setTimeout(() => finish('expired'), ms);
  function finish(why: 'expired' | 'stopped' | 'error') {
    if (done) return;
    done = true;
    clearTimeout(timer);
    g.clearWatch(id);
    onEnd(why);
  }
  return { stop: () => finish('stopped') };
}

/* ───────── Scheduled sender hook ───────── */

type Sender = (m: ScheduledMessage) => Promise<boolean>;
let _sender: Sender | null = null;
/** The thread registers its real send function here (it encrypts at send time, §15.2). */
export function setScheduledSender(fn: Sender | null) {
  _sender = fn;
}
/** Sends one scheduled message through the registered sender. Returns false (and keeps it queued) if there is no sender or it fails. */
export async function sendScheduledNow(m: ScheduledMessage): Promise<boolean> {
  if (!_sender) return false;
  const ok = await _sender(m).catch(() => false);
  if (ok) removeScheduled(m.id);
  return ok;
}

import { useSyncExternalStore } from 'react';
import { createMMKV } from 'react-native-mmkv';
import { V2_MOCKS_ENABLED } from './mockFlag';
import { enc, mapFailure, v2Request, type V2Reply } from './v2Http';
import {
  CatchUpMessage, CatchUpSummary, DataSaverSettings, DEFAULT_DATA_SAVER, DEFAULT_QUICK_REPLIES, IndexedMessage,
  Member, PollData, createDownloadGate, SearchKind, shouldAutoDownload, buildCatchUp, cleanQuickReplies, searchIndex, QUICK_REPLY_LIMIT,
} from './interactiveCore';

export * from './interactiveCore';

/**
 * Adapter for HopeChat 2.0 "More ways to chat". Everything that touches message text
 * stays on this phone (backend guide §15): the scheduled queue, quick replies, the
 * search index and the catch-up summary live in the 'hc-interactive' store. Saved
 * messages and reminders keep their text on the phone and mirror only references to
 * the server (§15.6, §15.7). Polls, mentions and live location use /api/v2/chats/...
 * Features the backend or an engine does not provide yet report an honest "not
 * available" state and never fake success.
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
/** Fire-and-forget mirror to the server. Remembers a missing endpoint so it is not asked again this session. */
const down = new Set<string>();
function mirror(feature: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, onOk?: (data: any) => void) {
  if (down.has(feature)) return;
  void v2Request(method, path, body).then(r => {
    if (r.ok) onOk?.(r.data);
    // Only a missing route (plain-text 404, no JSON message) means the feature is
    // not deployed. A 404 with a message ("Message not found", e.g. an older DM)
    // is about this one item and must not switch the feature off for the session.
    else if (r.unavailable && !r.message) down.add(feature);
  });
}
const savedPath = (chatId: string, messageId: string) => `/api/v2/me/saved/${enc(chatId)}/${enc(messageId)}`;

// PUT /api/v2/me/saved/:chatId/:messageId  (the server keeps only the reference, never the text)
export function saveMessage(m: Omit<SavedMessage, 'id' | 'savedAt'>) {
  if (isSaved(m.chatId, m.messageId)) return;
  write('saved', [...listSaved(), { ...m, id: `${m.chatId}:${m.messageId}`, savedAt: Date.now() }]);
  mirror('saved', 'PUT', savedPath(m.chatId, m.messageId));
}
// DELETE /api/v2/me/saved/:chatId/:messageId
export function unsaveMessage(chatId: string, messageId: string) {
  write('saved', listSaved().filter(s => !(s.chatId === chatId && s.messageId === messageId)));
  mirror('saved', 'DELETE', savedPath(chatId, messageId));
}
export function restoreSaved(item: SavedMessage) {
  if (isSaved(item.chatId, item.messageId)) return;
  write('saved', [...listSaved(), item]);
  mirror('saved', 'PUT', savedPath(item.chatId, item.messageId));
}
/** Server reference -> placeholder row for a message saved on another phone (its text is not on this one). Pure. */
export function savedFromRef(x: any): SavedMessage | null {
  if (!x || x.chatId == null || x.messageId == null) return null;
  const at = new Date(String(x.createdAt)).getTime();
  return {
    id: `${x.chatId}:${x.messageId}`, chatId: String(x.chatId), chatName: String(x.chatName ?? 'Chat'), messageId: String(x.messageId),
    sender: '', text: 'Saved on another device. Open the chat to read it.', kind: 'text', savedAt: Number.isFinite(at) ? at : Date.now(),
  };
}
// GET /api/v2/me/saved -> [{ chatId, messageId, createdAt }]. Adds references saved on other devices. Resolves true if the server answered.
export async function syncSaved(): Promise<boolean> {
  const r = await v2Request('GET', '/api/v2/me/saved');
  const rows = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.items) ? r.data.items : null;
  if (!r.ok || !rows) return false;
  const have = new Set(listSaved().map(x => x.id));
  const add = rows.map(savedFromRef).filter((x: SavedMessage | null): x is SavedMessage => !!x && !have.has(x.id));
  if (add.length) write('saved', [...listSaved(), ...add]);
  return true;
}

/* ───────── Reminders (device-side, §15.7) ───────── */

export type Reminder = { id: string; chatId: string; chatName: string; messageId: string; preview: string; remindAt: number; doneAt?: number };
export function listReminders(): Reminder[] {
  return read<Reminder[]>('reminders', []).sort((a, b) => a.remindAt - b.remindAt);
}
/** Local reminder id -> server id, so snooze / done / delete reach the right row. */
const remoteIds = (): Record<string, string> => read<Record<string, string>>('reminderRemote', {});
const setRemote = (localId: string, remoteId: string) => write('reminderRemote', { ...remoteIds(), [localId]: remoteId });
const remote = (localId: string) => remoteIds()[localId];

// POST /api/v2/me/reminders { chatId, messageId, remindAt }: the server keeps the reference and time, never the text.
export function addReminder(r: Omit<Reminder, 'id' | 'doneAt'>): Reminder {
  const item = { ...r, id: uid() };
  write('reminders', [...listReminders(), item]);
  // Local alarm first; dropped once the server confirms it will push this one.
  void scheduleLocalReminder(item);
  mirror('reminders', 'POST', '/api/v2/me/reminders', { chatId: r.chatId, messageId: r.messageId, remindAt: new Date(r.remindAt).toISOString() }, d => {
    if (d?.id != null) {
      setRemote(item.id, String(d.id));
      void cancelLocalReminder(item.id);
    }
  });
  return item;
}
// PATCH /api/v2/me/reminders/:id { remindAt } (snooze)
export function snoozeReminder(id: string, ms = 3_600_000) {
  const remindAt = Date.now() + ms;
  write('reminders', listReminders().map(r => (r.id === id ? { ...r, remindAt, doneAt: undefined } : r)));
  const rid = remote(id);
  if (rid) mirror('reminders', 'PATCH', `/api/v2/me/reminders/${enc(rid)}`, { remindAt: new Date(remindAt).toISOString() });
  else {
    const r = listReminders().find(x => x.id === id);
    if (r) void cancelLocalReminder(id).then(() => scheduleLocalReminder(r));
  }
}
// PATCH /api/v2/me/reminders/:id { done: true }
export function completeReminder(id: string) {
  void cancelLocalReminder(id);
  write('reminders', listReminders().map(r => (r.id === id ? { ...r, doneAt: Date.now() } : r)));
  const rid = remote(id);
  if (rid) mirror('reminders', 'PATCH', `/api/v2/me/reminders/${enc(rid)}`, { done: true });
}
// DELETE /api/v2/me/reminders/:id
export function removeReminder(id: string) {
  void cancelLocalReminder(id);
  write('reminders', listReminders().filter(r => r.id !== id));
  const rid = remote(id);
  if (rid) mirror('reminders', 'DELETE', `/api/v2/me/reminders/${enc(rid)}`);
}
/** Server reminder -> placeholder row for one set on another phone (the message text is not on this one). Pure. */
export function reminderFromRemote(x: any): Reminder | null {
  if (!x || x.id == null || x.chatId == null || x.messageId == null) return null;
  const at = new Date(String(x.remindAt)).getTime();
  if (!Number.isFinite(at)) return null;
  const done = x.doneAt ? new Date(String(x.doneAt)).getTime() : NaN;
  return {
    id: `r:${x.id}`, chatId: String(x.chatId), chatName: String(x.chatName ?? 'Chat'), messageId: String(x.messageId),
    preview: 'A message you set a reminder for', remindAt: at, doneAt: Number.isFinite(done) ? done : undefined,
  };
}
// GET /api/v2/me/reminders. Adds reminders set on other devices. Resolves true if the server answered.
export async function syncReminders(): Promise<boolean> {
  const r = await v2Request('GET', '/api/v2/me/reminders');
  const rows = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.items) ? r.data.items : null;
  if (!r.ok || !rows) return false;
  const known = new Set(Object.values(remoteIds()));
  const have = new Set(listReminders().map(x => x.id));
  const add: Reminder[] = [];
  for (const row of rows) {
    const rem = reminderFromRemote(row);
    if (!rem || known.has(String(row.id)) || have.has(rem.id)) continue;
    add.push(rem);
    setRemote(rem.id, String(row.id));
  }
  if (add.length) write('reminders', [...listReminders(), ...add]);
  return true;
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
  gate.set(s);
}

export type AutoDownloadKind = 'photo' | 'video' | 'file' | 'voice';
const AUTO_KIND: Record<AutoDownloadKind, 'photos' | 'videos' | 'files' | 'voice'> = {
  photo: 'photos', video: 'videos', file: 'files', voice: 'voice',
};

/**
 * Should this kind of media download by itself right now? Honours Settings > Data saver.
 * Returns true when Data saver is off. While the connection type is not known yet (or
 * on cellular) it is treated as NOT Wi-Fi, so 'Wi-Fi only' stays conservative.
 * 'Ask first' never auto-downloads; the bubble should show a tap-to-download state.
 * Usage: const auto = useAutoDownload('photo'); if (!auto) render blurred + size, tap to fetch.
 */
const gate = createDownloadGate(getDataSaver);
let netStarted = false;
function startNet() {
  if (netStarted) return;
  netStarted = true;
  try {
    // Lazy: the native module only exists on a device build.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const NetInfo = require('@react-native-community/netinfo').default as typeof import('@react-native-community/netinfo').default;
    const wifi = (t: string | null | undefined) => t === 'wifi' || t === 'ethernet';
    NetInfo.fetch().then(st => gate.setWifi(wifi(st.type))).catch(() => undefined);
    NetInfo.addEventListener(st => gate.setWifi(wifi(st.type)));
  } catch {
    netStarted = false;
  }
}
function subscribeGate(cb: () => void) {
  startNet();
  return gate.subscribe(cb);
}

export function useAutoDownload(kind: AutoDownloadKind): boolean {
  const k = AUTO_KIND[kind];
  return useSyncExternalStore(subscribeGate, () => gate.get(k), () => gate.get(k));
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
/** Server mention -> row. The server cannot read message text, so the row says who mentioned you. Pure. */
export function mapMention(x: any, chatId: string): MentionItem | null {
  if (!x || (x.messageId == null && x.id == null)) return null;
  const at = new Date(String(x.createdAt ?? x.at)).getTime();
  const sender = String(x.senderName ?? x.sender?.name ?? 'Someone');
  return {
    id: String(x.messageId ?? x.id),
    chatId: String(x.chatId ?? chatId),
    chatName: String(x.chatName ?? 'this chat'),
    sender,
    text: typeof x.preview === 'string' && x.preview ? x.preview : `${sender} mentioned you`,
    at: Number.isFinite(at) ? at : Date.now(),
  };
}
// GET /api/v2/chats/:chatId/mentions. Without a chat id there is no cross-chat list on the server yet.
export type MentionsResult = { ok: true; items: MentionItem[] } | { ok: false };
/** Tells "failed to load" apart from "no mentions". */
export async function fetchMentions(chatId?: string): Promise<MentionsResult> {
  if (chatId) {
    const r = await v2Request('GET', `/api/v2/chats/${enc(chatId)}/mentions`);
    if (r.ok) {
      const rows = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.items) ? r.data.items : [];
      return { ok: true, items: rows.map((x: any) => mapMention(x, chatId)).filter(Boolean) as MentionItem[] };
    }
    if (!r.unavailable) return { ok: false };
  }
  if (!V2_MOCKS_ENABLED) return chatId ? { ok: false } : { ok: true, items: [] };
  return { ok: true, items: [{ id: 'm1', chatId: 'c1', chatName: 'Friends', sender: 'Rafi Hasan', text: '@Me Friday te ashbi to?', at: Date.now() - 3_600_000 }] };
}
export async function getMentions(chatId?: string): Promise<MentionItem[]> {
  const r = await fetchMentions(chatId);
  return r.ok ? r.items : [];
}
// MOCK(backend): members come from the chat's participant list; sample only.
export function sampleMembers(): Member[] {
  if (!V2_MOCKS_ENABLED) return [];
  return [{ id: 'u1', name: 'Sadia Islam', recent: true }, { id: 'u2', name: 'Rafi Hasan' }, { id: 'u3', name: 'Nila Akter' }];
}

/* ───────── Polls (§15.1: no endpoint yet) ───────── */

export type PollDraft = { question: string; options: string[]; multiple: boolean; anonymous: boolean; closesAt: number | null };
export type AdapterResult = { ok: true; pollId?: string; messageId?: string } | { ok: false; reason: 'unavailable' | 'closed' | 'forbidden' | 'error'; message?: string };
export const POLLS_NOT_AVAILABLE = 'Polls are not available on this build yet.';

let pollsDown = false;
export function pollsAvailable(): boolean {
  // Optimistic until the server says the endpoint is missing; sample data keeps it on in dev builds.
  return V2_MOCKS_ENABLED || !pollsDown;
}
/** Failed poll reply -> reason. 409/410 = closed or expired, 403 = not allowed. Pure. */
export function pollFailure(r: Pick<V2Reply, 'status' | 'unavailable' | 'errorBody' | 'message'>): Extract<AdapterResult, { ok: false }> {
  if (r.unavailable) return { ok: false, reason: 'unavailable' };
  if (r.status === 409 || r.status === 410 || r.errorBody?.code === 'POLL_CLOSED') return { ok: false, reason: 'closed' };
  const f = mapFailure(r);
  if (f.reason === 'forbidden') return { ok: false, reason: 'forbidden', message: f.message };
  return { ok: false, reason: 'error', message: r.message || undefined };
}
async function pollCall(method: 'POST' | 'PUT', path: string, body: unknown, mock: AdapterResult): Promise<AdapterResult> {
  const r = await v2Request(method, path, body);
  if (r.ok) {
    return { ok: true, pollId: r.data?.pollId != null ? String(r.data.pollId) : r.data?.id != null ? String(r.data.id) : undefined, messageId: r.data?.messageId != null ? String(r.data.messageId) : undefined };
  }
  if (r.unavailable) {
    pollsDown = true;
    return V2_MOCKS_ENABLED ? mock : { ok: false, reason: 'unavailable' };
  }
  return pollFailure(r);
}
const poll = (chatId: string) => `/api/v2/chats/${enc(chatId)}/polls`;
const numeric = (ids: string[]) => ids.map(String); // option ids are strings

// POST /api/v2/chats/:chatId/polls { question, options[], multiple, anonymous, closesAt }
import { cancelLocalReminder, scheduleLocalReminder } from './reminderLocal';
export { encodePollText, decodePollText } from './pollWire';
import { encodePollText } from './pollWire';
/** `seal` encrypts for this chat exactly like a text message; null = refused. */
export async function createPoll(
  chatId: string,
  d: PollDraft,
  seal: (plain: string) => Promise<string | null> = async p => p,
): Promise<AdapterResult> {
  const content = await seal(encodePollText(d));
  if (content == null) return { ok: false, reason: 'error', message: 'Could not send securely. Try again in a moment.' };
  return pollCall('POST', poll(chatId), {
    content, optionCount: d.options.length, multiple: d.multiple, anonymous: d.anonymous,
    closesAt: d.closesAt == null ? null : new Date(d.closesAt).toISOString(),
  }, { ok: true });
}
// PUT /api/v2/chats/:chatId/polls/:pollId/vote { optionIds }
export async function votePoll(chatId: string, pollId: string, optionIds: string[]): Promise<AdapterResult> {
  return pollCall('PUT', `${poll(chatId)}/${enc(pollId)}/vote`, { optionIds: numeric(optionIds) }, { ok: true });
}
// POST /api/v2/chats/:chatId/polls/:pollId/close
export async function closePoll(chatId: string, pollId: string): Promise<AdapterResult> {
  return pollCall('POST', `${poll(chatId)}/${enc(pollId)}/close`, undefined, { ok: true });
}
/** GET poll payload -> PollData. Option text is not on the server (it is in the message), so `texts` fills it in. Pure. */
export function mapPoll(d: any, texts: Record<string, string> = {}): PollData | null {
  if (!d || d.id == null) return null;
  const closes = d.closesAt ? new Date(String(d.closesAt)).getTime() : NaN;
  const closed = d.closedAt ? new Date(String(d.closedAt)).getTime() : NaN;
  const opts = Array.isArray(d.options) ? d.options : [];
  return {
    id: String(d.id),
    question: String(d.question ?? ''),
    multiple: d.multiple === true,
    anonymous: d.anonymous === true,
    closesAt: Number.isFinite(closes) ? closes : null,
    closedAt: Number.isFinite(closed) ? closed : null,
    myVotes: Array.isArray(d.myVotes) ? d.myVotes.map(String) : [],
    createdByMe: d.createdByMe === true,
    options: opts.map((o: any) => ({
      id: String(o.id), text: String(o.text ?? texts[String(o.id)] ?? ''), votes: Math.max(0, Number(o.votes ?? o.count) || 0),
      voters: Array.isArray(o.voters) ? o.voters.map(String) : undefined,
    })),
  };
}
// GET /api/v2/chats/:chatId/polls/:pollId -> counts, myVotes, voters (never for anonymous polls)
export async function getPoll(chatId: string, pollId: string, texts?: Record<string, string>): Promise<PollData | null> {
  const r = await v2Request('GET', `${poll(chatId)}/${enc(pollId)}`);
  return r.ok ? mapPoll(r.data, texts) : null;
}
/** Server counts joined with the decrypted question and option text (by position). */
export async function getPollForMessage(chatId: string, pollId: string, question: string, optionTexts: string[]): Promise<PollData | null> {
  const r = await v2Request('GET', `${poll(chatId)}/${enc(pollId)}`);
  if (!r.ok || !r.data) return null;
  const texts: Record<string, string> = {};
  for (const o of Array.isArray((r.data as any).options) ? (r.data as any).options : []) {
    texts[String(o.id)] = optionTexts[Number(o.position)] ?? '';
  }
  const m = mapPoll({ ...(r.data as object), question }, texts);
  return m;
}
// Sample poll for the design preview (dev builds only).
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
/**
 * The plain text a location is sent as (there is no location message kind). The place name, when known, goes on the
 * first line; older apps just show both lines and the link still works.
 */
export function locationMessageText(c: Coords, name?: string | null): string {
  const label = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return `\u{1F4CD} Location: ${label ? `${label}\n` : ''}${mapsWebUrl(c)}`;
}
const LOCATION_TEXT_RE = /^\u{1F4CD} Location: (?:([^\n]{1,80})\n)?https:\/\/maps\.apple\.com\/\?ll=(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/u;
/** Reads a message made by locationMessageText. Anything else (including text with extra words) is null. */
export function parseLocationText(text: string): { coords: Coords; label?: string } | null {
  const m = LOCATION_TEXT_RE.exec(text.trim());
  if (!m) return null;
  const lat = Number(m[2]);
  const lng = Number(m[3]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { coords: { lat, lng }, label: m[1] };
}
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

/* ───────── Live location sharing on the server (§15.8) ───────── */

export type LiveShareResult = { ok: true; shareId: string; expiresAt: number | null } | { ok: false; reason: 'unavailable' | 'forbidden' | 'limit' | 'error' };
const liveBase = (chatId: string) => `/api/v2/chats/${enc(chatId)}/live-location`;
function liveFail(r: V2Reply): Extract<LiveShareResult, { ok: false }> {
  if (r.unavailable) return { ok: false, reason: 'unavailable' };
  if (r.status === 403) return { ok: false, reason: 'forbidden' };
  if (r.status === 409 || r.status === 429) return { ok: false, reason: 'limit' };
  return { ok: false, reason: 'error' };
}
// POST /api/v2/chats/:chatId/live-location { duration: '15m' | '1h' | '8h' } -> { id, expiresAt }
export async function startLiveShare(chatId: string, plan: LivePlan['id']): Promise<LiveShareResult> {
  const r = await v2Request('POST', liveBase(chatId), { duration: plan });
  if (!r.ok) return liveFail(r);
  const exp = r.data?.expiresAt ? new Date(String(r.data.expiresAt)).getTime() : NaN;
  return { ok: true, shareId: String(r.data?.id), expiresAt: Number.isFinite(exp) ? exp : null };
}
// PUT /api/v2/chats/:chatId/live-location/:id { lat, lng } (every 5 to 15 seconds). Returns false once the share has ended.
export async function updateLiveShare(chatId: string, shareId: string, c: Coords): Promise<boolean> {
  const r = await v2Request('PUT', `${liveBase(chatId)}/${enc(shareId)}`, { lat: c.lat, lng: c.lng });
  return r.ok;
}
// DELETE /api/v2/chats/:chatId/live-location/:id
export async function stopLiveShare(chatId: string, shareId: string): Promise<boolean> {
  const r = await v2Request('DELETE', `${liveBase(chatId)}/${enc(shareId)}`);
  return r.ok;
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

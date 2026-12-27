import { createMMKV, type MMKV } from 'react-native-mmkv';
import type { ConversationSummary } from '../context/ChatsContext';
import type { ExtendedMessage } from '../components/types/chat';
import type { StoryRing } from '../data/storyFeedCache';
import { settleStalePending } from './stalePending';

let _storage: MMKV | null = null;
function storage(): MMKV {
  if (!_storage) _storage = createMMKV({ id: 'hopechat-offline-cache' });
  return _storage;
}

function dirKey(userId: string): string {
  return `chat_dir_v1_${userId}`;
}

function threadPage1Key(conversationId: string): string {
  return `thread_p1_v1_${conversationId}`;
}

function requestsKey(userId: string): string {
  return `msg_requests_v1_${userId}`;
}

function reviveMessage(m: ExtendedMessage): ExtendedMessage {
  const raw = m.createdAt as unknown;
  const d =
    raw instanceof Date
      ? raw
      : typeof raw === 'string' || typeof raw === 'number'
        ? new Date(raw)
        : new Date();
  return { ...m, createdAt: d };
}

function reviveConversationSummary(row: ConversationSummary): ConversationSummary {
  return {
    ...row,
    messages: (row.messages ?? []).map(reviveMessage),
  };
}

export function readChatDirectoryCache(userId: string): ConversationSummary[] | null {
  if (!userId || userId === 'me') return null;
  const raw = storage().getString(dirKey(userId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed.map(reviveConversationSummary);
  } catch {
    return null;
  }
}

export function writeChatDirectoryCache(
  userId: string,
  rows: ConversationSummary[],
): void {
  if (!userId || userId === 'me') return;
  try {
    storage().set(dirKey(userId), JSON.stringify(rows));
  } catch (e) {
    console.warn('[offlineCache] writeChatDirectoryCache', e);
  }
}

export function readThreadMessagesCache(
  conversationId: string,
  /** The caller's kind of chat. An older and a newer chat can have the same id: the other one's page is not shown. */
  v2?: boolean,
): ExtendedMessage[] | null {
  if (!conversationId) return null;
  const kind = storage().getString(`${threadPage1Key(conversationId)}:kind`);
  if (v2 != null && kind && kind !== (v2 ? 'v2' : 'v1')) return null;
  const raw = storage().getString(threadPage1Key(conversationId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return settleStalePending(parsed.map(m => reviveMessage(m as ExtendedMessage)));
  } catch {
    return null;
  }
}

/** Drop a thread's cached page (clear chat / delete chat). */
export function clearThreadMessagesCache(conversationId: string): void {
  if (!conversationId) return;
  try {
    storage().remove(threadPage1Key(conversationId));
  } catch { /* best-effort */ }
}

export function writeThreadMessagesCache(
  conversationId: string,
  messagesAsc: ExtendedMessage[],
  v2?: boolean,
): void {
  if (!conversationId) return;
  try {
    const payload = JSON.stringify(messagesAsc, (_k, v) =>
      v instanceof Date ? v.toISOString() : v,
    );
    storage().set(threadPage1Key(conversationId), payload);
    if (v2 != null) storage().set(`${threadPage1Key(conversationId)}:kind`, v2 ? 'v2' : 'v1');
  } catch (e) {
    console.warn('[offlineCache] writeThreadMessagesCache', e);
  }
}

// ─── Locally hidden conversations (deleted / archived) ───────────────────────
// Persists across reloads so that reloadConversations() can't restore a chat
// the user explicitly removed — even when the server still returns it (e.g.
// while the backend delete/archive endpoint hasn't been deployed yet).

const HIDDEN_CONVS_KEY = 'hidden_conversations_v1';

const HIDDEN_AT_KEY = 'hidden_conversations_at_v1';

function readHiddenAt(): Record<string, number> {
  try {
    const raw = storage().getString(HIDDEN_AT_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/**
 * @param lastActivityAt The conversation's last activity as the SERVER stamped
 * it (the row's `sortAt`). Revival compares server timestamps, so it must be
 * recorded in server time: the phone clock used before could run minutes ahead
 * of the server, and every message that arrived inside that skew failed to
 * bring the deleted/cleared chat back — the chat just stayed gone.
 */
export function addHiddenConversation(id: string, lastActivityAt?: number | null): void {
  if (!id) return;
  try {
    const existing = getHiddenConversationIds();
    const next = Array.from(new Set([...existing, id]));
    storage().set(HIDDEN_CONVS_KEY, JSON.stringify(next));
    // The activity cutoff — a NEW message after it revives the chat instead of
    // leaving it gone forever (WhatsApp behaviour: deleting a chat doesn't
    // block the peer). Device-clock fallback keeps the old 2s slack.
    const cutoff =
      typeof lastActivityAt === 'number' && lastActivityAt > 0
        ? lastActivityAt
        : Date.now() + 2000;
    storage().set(HIDDEN_AT_KEY, JSON.stringify({ ...readHiddenAt(), [id]: cutoff }));
  } catch { /* best-effort */ }
}

export function removeHiddenConversation(id: string): void {
  if (!id) return;
  try {
    const existing = getHiddenConversationIds();
    storage().set(HIDDEN_CONVS_KEY, JSON.stringify(existing.filter(x => x !== id)));
    const at = readHiddenAt();
    delete at[id];
    storage().set(HIDDEN_AT_KEY, JSON.stringify(at));
  } catch { /* best-effort */ }
}

/**
 * Un-hide any hidden conversation the server reports activity on AFTER it was
 * hidden. Archived chats (no timestamp recorded by older builds) are untouched.
 */
export function reviveHiddenConversationsWithNewActivity(
  lastActivityMsById: Map<string, number>,
): void {
  try {
    const at = readHiddenAt();
    for (const id of getHiddenConversationIds()) {
      const hiddenAt = at[id];
      const last = lastActivityMsById.get(id);
      if (hiddenAt && last && last > hiddenAt) removeHiddenConversation(id);
    }
  } catch { /* best-effort */ }
}

export function getHiddenConversationIds(): string[] {
  try {
    const raw = storage().getString(HIDDEN_CONVS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

// ─── Archived conversations ─────────────────────────────────────────────────
// Archiving hides a chat from the main inbox via the generic hidden-list above,
// but that list only stores bare ids — not enough to render a row on the
// Archive screen. This stores a full snapshot (taken at archive time) per
// conversation so Archive can render without an extra network round-trip,
// and be reversed (unarchive) without losing the row.

const ARCHIVED_CONVS_KEY = 'archived_conversations_v1';

export function addArchivedConversation(conv: ConversationSummary): void {
  if (!conv?.id) return;
  try {
    const existing = getArchivedConversations();
    const next = [conv, ...existing.filter(c => c.id !== conv.id)];
    storage().set(ARCHIVED_CONVS_KEY, JSON.stringify(next));
  } catch { /* best-effort */ }
}

export function removeArchivedConversation(id: string): void {
  if (!id) return;
  try {
    const existing = getArchivedConversations();
    storage().set(
      ARCHIVED_CONVS_KEY,
      JSON.stringify(existing.filter(c => c.id !== id)),
    );
  } catch { /* best-effort */ }
}

export function getArchivedConversations(): ConversationSummary[] {
  try {
    const raw = storage().getString(ARCHIVED_CONVS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ConversationSummary[]) : [];
  } catch {
    return [];
  }
}

// ─── Story feed cache ─────────────────────────────────────────────────────────

function storyFeedKey(userId: string): string {
  return `story_feed_v1_${userId}`;
}

export function readStoryFeedCache(userId: string): StoryRing[] | null {
  if (!userId || userId === 'me') return null;
  const raw = storage().getString(storyFeedKey(userId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoryRing[]) : null;
  } catch {
    return null;
  }
}

export function writeStoryFeedCache(userId: string, rings: StoryRing[]): void {
  if (!userId || userId === 'me') return;
  try {
    storage().set(storyFeedKey(userId), JSON.stringify(rings));
  } catch (e) {
    console.warn('[offlineCache] writeStoryFeedCache', e);
  }
}

// ─── Notifications cache ───────────────────────────────────────────────────────

function notificationsKey(userId: string): string {
  return `notifications_v1_${userId}`;
}

export function readNotificationsCache(userId: string): unknown[] | null {
  if (!userId || userId === 'me') return null;
  const raw = storage().getString(notificationsKey(userId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeNotificationsCache(userId: string, items: unknown[]): void {
  if (!userId || userId === 'me') return;
  try {
    storage().set(notificationsKey(userId), JSON.stringify(items));
  } catch (e) {
    console.warn('[offlineCache] writeNotificationsCache', e);
  }
}

// ─── Message requests cache ───────────────────────────────────────────────────

export function readRequestsCache(userId: string): unknown[] | null {
  if (!userId || userId === 'me') return null;
  const raw = storage().getString(requestsKey(userId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeRequestsCache(userId: string, items: unknown[]): void {
  if (!userId || userId === 'me') return;
  try {
    storage().set(requestsKey(userId), JSON.stringify(items));
  } catch (e) {
    console.warn('[offlineCache] writeRequestsCache', e);
  }
}

// ─── Pending request count cache ──────────────────────────────────────────────
// Persists the badge count so it shows immediately on next cold start.

function requestCountKey(userId: string): string {
  return `msg_request_count_v1_${userId}`;
}

export function readRequestCountCache(userId: string): number | null {
  if (!userId || userId === 'me') return null;
  const raw = storage().getNumber(requestCountKey(userId));
  return raw != null ? raw : null;
}

export function writeRequestCountCache(userId: string, count: number): void {
  if (!userId || userId === 'me') return;
  try { storage().set(requestCountKey(userId), count); } catch { /* best-effort */ }
}

/**
 * How many requests the user had already seen when they last opened the
 * Requests folder. The badge shows the delta against the server count, so
 * opening the folder once clears it without needing to visit each chat.
 */
function requestsSeenKey(userId: string): string {
  return `msg_requests_seen_v1_${userId}`;
}

export function readRequestsSeenCount(userId: string): number {
  if (!userId || userId === 'me') return 0;
  try {
    return storage().getNumber(requestsSeenKey(userId)) ?? 0;
  } catch {
    return 0;
  }
}

export function writeRequestsSeenCount(userId: string, count: number): void {
  if (!userId || userId === 'me') return;
  try { storage().set(requestsSeenKey(userId), count); } catch { /* best-effort */ }
}

// ─── Thread messages cache ────────────────────────────────────────────────────

/** Append a local-only group system event (member joined/left) to the thread cache. */
export function appendGroupSystemMessage(
  conversationId: string,
  text: string,
): void {
  if (!conversationId) return;
  const msg: ExtendedMessage = {
    _id: `group_evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text,
    createdAt: new Date(),
    user: { _id: 'system', name: 'System' },
    system: true,
  };
  const existing = readThreadMessagesCache(conversationId) ?? [];
  writeThreadMessagesCache(conversationId, [...existing, msg]);
}

/** Append a local-only call row (asc order: newest at end, matching server page cache). */
export function appendCallLogToThreadCache(
  conversationId: string,
  msg: ExtendedMessage,
): void {
  if (!conversationId) return;
  const existing = readThreadMessagesCache(conversationId) ?? [];
  writeThreadMessagesCache(conversationId, [...existing, msg]);
}

function messageTimeMs(m: ExtendedMessage): number {
  const raw = m.createdAt as unknown;
  if (raw instanceof Date) return raw.getTime();
  const d = new Date(raw as string | number);
  return Number.isFinite(d.getTime()) ? d.getTime() : 0;
}

/** Keep client-only `call_evt_*` rows when hydrating from the server (same thread). */
export function mergeLocalCallLogsFromCache(
  conversationId: string,
  serverAsc: ExtendedMessage[],
): ExtendedMessage[] {
  const cached = readThreadMessagesCache(conversationId) ?? [];
  const serverIds = new Set(serverAsc.map(m => String(m._id)));
  const extra = cached.filter(
    m =>
      m.messageKind === 'call_log' &&
      String(m._id).startsWith('call_evt_') &&
      !serverIds.has(String(m._id)),
  );
  if (extra.length === 0) return serverAsc;
  const merged = [...serverAsc, ...extra];
  merged.sort((a, b) => messageTimeMs(a) - messageTimeMs(b));
  return merged;
}

/**
 * Wipe every cached artefact of a signed-out account from this device.
 *
 * Caches are keyed per user, so the NEXT account never reads them — but without
 * this they stayed on disk indefinitely after logout: conversation lists with
 * names and message previews, thread message bodies, story rings, notifications.
 * On a shared or resold phone that is the previous person's chat history sitting
 * in plain MMKV. Logging out should take your data with it.
 *
 * Deliberately clears the whole store rather than enumerating key prefixes: the
 * only thing in it is per-user cache, all of it re-fetchable from the server.
 */
export function clearOfflineCacheForLogout(): void {
  try {
    storage().clearAll();
  } catch (e) {
    console.warn('[offlineCache] clearOfflineCacheForLogout', e);
  }
}

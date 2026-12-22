/**
 * The on-device message search index: one capped list per chat in the 'hc-interactive' store.
 * Message text never leaves the phone. Parsed lists are kept in memory so typing stays fast.
 */
import { createMMKV, type MMKV } from 'react-native-mmkv';
import type { IndexedMessage } from '../v2/interactiveCore';

export const INDEX_CAP = 3000;
const PREFIX = 'idx:';

let _kv: MMKV | null = null;
const kv = () => (_kv ??= createMMKV({ id: 'hc-interactive' }));
const mem = new Map<string, IndexedMessage[]>();

export function readIndex(chatId: string): IndexedMessage[] {
  let rows = mem.get(chatId);
  if (!rows) {
    try {
      const raw = kv().getString(PREFIX + chatId);
      const parsed = raw ? JSON.parse(raw) : [];
      rows = Array.isArray(parsed) ? (parsed as IndexedMessage[]) : [];
    } catch {
      rows = [];
    }
    mem.set(chatId, rows);
  }
  return rows;
}

function writeIndex(chatId: string, rows: IndexedMessage[]) {
  mem.set(chatId, rows);
  try {
    kv().set(PREFIX + chatId, JSON.stringify(rows));
  } catch {
    /* storage full: the index is a convenience */
  }
}

const same = (a: IndexedMessage, b: IndexedMessage) =>
  a.text === b.text && a.kind === b.kind && a.at === b.at && a.sender === b.sender && a.media === b.media;

/** Adds or updates rows (an edit replaces the old text). Writes only when something changed. */
export function upsertIndex(chatId: string, msgs: IndexedMessage[], removeIds: readonly string[] = []) {
  const byId = new Map(readIndex(chatId).map(m => [m.id, m]));
  let changed = false;
  for (const id of removeIds) changed = byId.delete(id) || changed;
  for (const m of msgs) {
    const old = byId.get(m.id);
    if (old && same(old, m)) continue;
    byId.set(m.id, m);
    changed = true;
  }
  if (changed) writeIndex(chatId, [...byId.values()].sort((a, b) => b.at - a.at).slice(0, INDEX_CAP));
}

export function removeFromIndex(chatId: string, ids: readonly string[]) {
  if (ids.length) upsertIndex(chatId, [], ids);
}

/**
 * A page of history was just read from the server: any indexed message inside the span it
 * covers that the server no longer returns was deleted or cleared, so it must stop matching.
 * `newest` = the page was the latest one; `oldest` = there is nothing older.
 */
export function reconcileIndex(chatId: string, presentIds: readonly string[], edges: { newest: boolean; oldest: boolean }) {
  const numbers = presentIds.map(Number).filter(Number.isFinite);
  if (!numbers.length) return;
  const min = edges.oldest ? -Infinity : Math.min(...numbers);
  // A message sent while the request was in flight can be newer than the page: leave it.
  const max = Math.max(...numbers);
  const present = new Set(presentIds);
  removeFromIndex(
    chatId,
    readIndex(chatId)
      .filter(m => !present.has(m.id) && Number(m.id) >= min && Number(m.id) <= max)
      .map(m => m.id),
  );
}

export function removeChatIndex(chatId: string) {
  mem.delete(chatId);
  try {
    kv().remove(PREFIX + chatId);
  } catch {
    /* nothing stored */
  }
}

/** Logout: the next account on this phone must not be able to search these messages. */
export function clearSearchIndex() {
  mem.clear();
  try {
    for (const key of kv().getAllKeys()) if (key.startsWith(PREFIX)) kv().remove(key);
  } catch {
    /* nothing stored */
  }
}

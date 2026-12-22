/** Message hits across chats for the main search screen. Pure apart from the two readers passed in. */
import type { IndexedMessage } from '../v2/interactiveCore';
import { matchesNormalized, normalizeSearch, searchTokens } from './searchCore';

export type SearchableChat = { id: string; name: string };
export type MessageHit<C extends SearchableChat> = { chat: C; message: IndexedMessage };

const folded = new WeakMap<IndexedMessage, string>();
export function foldedText(m: IndexedMessage): string {
  let s = folded.get(m);
  if (s === undefined) folded.set(m, (s = normalizeSearch(m.text)));
  return s;
}

/** Chats whose messages or names may appear in search: not hidden, not locked. */
export function searchableChats<C extends SearchableChat>(
  chats: C[],
  isHidden: (id: string) => boolean,
  isLocked: (id: string) => boolean,
): C[] {
  return chats.filter(c => !isHidden(String(c.id)) && !isLocked(String(c.id)));
}

/**
 * Newest matching messages across the given chats. Only chats in the list are read, so a
 * hidden, locked or deleted chat can never surface through its index.
 */
export function searchAllMessages<C extends SearchableChat>(
  chats: C[],
  query: string,
  read: (chatId: string) => IndexedMessage[],
  isGone: (chatId: string, at: number) => boolean = () => false,
  limit = 100,
  perChat = 20,
): MessageHit<C>[] {
  const tokens = searchTokens(query);
  if (!tokens.length) return [];
  const hits: MessageHit<C>[] = [];
  for (const chat of chats) {
    const id = String(chat.id);
    let n = 0;
    // The index is stored newest first.
    for (const message of read(id)) {
      if (!matchesNormalized(foldedText(message), tokens) || isGone(id, message.at)) continue;
      hits.push({ chat, message });
      if (++n >= perChat) break;
    }
  }
  return hits.sort((a, b) => b.message.at - a.message.at).slice(0, limit);
}

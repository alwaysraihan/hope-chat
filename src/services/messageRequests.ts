/** Message-request rules shared by the Requests folder, the thread and the chat list. */

/** DeviceEventEmitter event: a pending request was accepted or left the folder (here or on another device). */
export const REQUEST_CHANGED_EVENT = 'hopechat:request-changed';

export type RequestChange = {
  chatId: string;
  type: 'accepted' | 'removed';
  /** v1 and v2 chat ids collide; undefined only when the server did not say. */
  v1?: boolean;
};

export const requestKey = (chatId: string, v2: boolean): string => `${v2 ? 'v2' : 'v1'}:${chatId}`;

export const isSameChat = (change: RequestChange, chat: { id: string; isV1Chat?: boolean }): boolean =>
  change.chatId === String(chat.id) && (change.v1 === undefined || change.v1 === !!chat.isV1Chat);

/** A chat somebody opened but never wrote in. Old servers list these as requests. */
export function isEmptyRequest(chat: {
  status?: unknown;
  messages?: unknown[] | null;
  lastMessage?: unknown;
  lastMessageAt?: unknown;
}): boolean {
  return (
    String(chat.status ?? '').toUpperCase() === 'REQUESTED' &&
    !chat.messages?.length &&
    !chat.lastMessage &&
    !chat.lastMessageAt
  );
}

/** Only v2 message rows carry `viewerRead`. Used to tell apart two chats that share a numeric id. */
export const isV2Message = (message: object): boolean => 'viewerRead' in message;

type Row = { id: string; isV1Chat?: boolean; needsAcceptance?: boolean };

/**
 * Puts a just-accepted request into the chat list. A different chat that happens to share the id is left
 * alone (the next refresh sorts it out).
 */
export function upsertAccepted<T extends Row>(list: T[], chat: T): T[] {
  const existing = list.find(c => c.id === chat.id);
  if (!existing) return [{ ...chat, needsAcceptance: false }, ...list];
  if (!!existing.isV1Chat !== !!chat.isV1Chat) return list;
  return list.map(c => (c === existing ? { ...c, needsAcceptance: false } : c));
}

/** Undo of `upsertAccepted` when the server refused. */
export function revertAccepted<T extends Row>(list: T[], chat: T): T[] {
  return list.filter(c => !(c.id === chat.id && !!c.isV1Chat === !!chat.isV1Chat));
}

const inFlight = new Map<string, Promise<unknown>>();

/** A second tap while the first request is running gets the same answer instead of a second call. */
export function singleFlight<T>(key: string, run: () => Promise<T>): Promise<T> {
  const running = inFlight.get(key);
  if (running) return running as Promise<T>;
  const next = run().finally(() => inFlight.delete(key));
  inFlight.set(key, next);
  return next;
}

/** Removals started on this screen, so their own socket echo does not navigate back a second time. */
const localRemovals = new Set<string>();
export const markLocalRemoval = (chatId: string): void => {
  localRemovals.add(chatId);
};
export const isLocalRemoval = (chatId: string): boolean => localRemovals.has(chatId);

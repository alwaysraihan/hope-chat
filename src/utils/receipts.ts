/**
 * Pure helpers for Sent / Delivered / Seen on my own messages. Delivery only ever moves forward.
 */
import { normalizeChatUserId } from './chatUserId';
import type { ExtendedMessage } from '../components/types/chat';

type Delivery = ExtendedMessage['delivery'];

const RANK = { sent: 1, delivered: 2, read: 3 } as const;

export const deliveryRank = (d: Delivery): number => (d ? RANK[d.state] ?? 0 : 0);

export const isSameUser = (a: unknown, b: unknown): boolean => {
  const x = normalizeChatUserId(String(a ?? '')) || String(a ?? '');
  const y = normalizeChatUserId(String(b ?? '')) || String(b ?? '');
  return !!x && x === y;
};

function raise(
  list: ExtendedMessage[],
  me: string,
  next: NonNullable<Delivery>,
  match: (m: ExtendedMessage) => boolean,
): ExtendedMessage[] {
  let changed = false;
  const out = list.map(m => {
    if (m.pending || m.failed || m.system) return m;
    if (!isSameUser(m.user?._id, me) || deliveryRank(m.delivery) >= deliveryRank(next) || !match(m)) return m;
    changed = true;
    return { ...m, delivery: next };
  });
  return changed ? out : list;
}

/** The peer read the chat at `readAt`: my messages sent up to then are Seen. */
export function applyRead(list: ExtendedMessage[], me: string, readAt: string): ExtendedMessage[] {
  const until = new Date(readAt).getTime();
  if (!Number.isFinite(until)) return list;
  return raise(list, me, { state: 'read', readAt }, m => new Date(m.createdAt as Date).getTime() <= until);
}

/** The phone that has one of these has my earlier ones too. */
export function applyDelivered(list: ExtendedMessage[], me: string, ids: ReadonlySet<string>): ExtendedMessage[] {
  const upTo = Math.max(-1, ...[...ids].map(Number).filter(Number.isFinite));
  return raise(list, me, { state: 'delivered' }, m => ids.has(String(m._id)) || Number(m._id) <= upTo);
}

/** A fresh server list must not lose what a live event already told us (an older server does not store "delivered"). */
export function keepDeliveryUpgrades(prev: ExtendedMessage[], next: ExtendedMessage[]): ExtendedMessage[] {
  const known = new Map(prev.filter(m => m.delivery).map(m => [String(m._id), m.delivery]));
  if (known.size === 0) return next;
  return next.map(m => {
    const old = known.get(String(m._id));
    return deliveryRank(old) > deliveryRank(m.delivery) ? { ...m, delivery: old } : m;
  });
}

/** Id of my newest message the peer has seen (list is oldest first). */
export function latestSeenOwnId(list: ExtendedMessage[], me: string): string | null {
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]!;
    if (m.pending || m.failed || m.system) continue;
    if (m.delivery?.state === 'read' && isSameUser(m.user?._id, me)) return String(m._id);
  }
  return null;
}

/** Id of the newest message someone else sent (list is oldest first). */
export function newestPeerMessageId(list: ReadonlyArray<ExtendedMessage>, me: string): string | null {
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]!;
    if (m.pending || m.failed || m.system || isSameUser(m.user?._id, me)) continue;
    return String(m._id);
  }
  return null;
}

/** How long to wait before telling the server again: at once, or a moment later while messages pour in. */
export const READ_MARK_GAP_MS = 800;
export const readMarkDelay = (now: number, lastAt: number): number =>
  Math.max(0, Math.min(READ_MARK_GAP_MS, lastAt + READ_MARK_GAP_MS - now));

export type ReceiptIndicator = 'sending' | 'sent' | 'delivered' | 'seen';

/**
 * Which mark sits under one of my messages (Messenger style): only my newest message shows its
 * progress; "seen" (their avatar) sits on the newest message they read. In groups the member avatars
 * (`groupSeenByMessage`) replace the mark; without them (older server) it stops at delivered.
 */
export function receiptIndicator(o: {
  isOwn: boolean;
  isNewest: boolean;
  isSeenAnchor: boolean;
  delivery: 'sent' | 'delivered' | 'read' | undefined;
  pending?: boolean;
  failed?: boolean;
  isGroup?: boolean;
}): ReceiptIndicator | null {
  if (!o.isOwn || o.failed) return null;
  if (o.isSeenAnchor && !o.isGroup) return 'seen';
  if (!o.isNewest) return null;
  if (o.pending) return 'sending';
  if (o.delivery === 'read') return o.isGroup ? 'delivered' : 'seen';
  return o.delivery === 'delivered' ? 'delivered' : 'sent';
}

/**
 * Messenger's group "seen by": each member appears once, under the newest message they have read,
 * taken from the server's `readByUserIds` or from a live event (`live`: reader -> last read message id).
 * `list` is oldest first. Returns message id -> readers.
 */
export function groupSeenByMessage(
  list: ExtendedMessage[],
  me: string,
  live: ReadonlyMap<string, number> = new Map(),
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const placed = new Set<string>();
  const add = (messageId: string, reader: string) => {
    const id = normalizeChatUserId(reader) || reader;
    if (placed.has(id) || isSameUser(id, me)) return;
    placed.add(id);
    const at = out.get(messageId);
    if (at) at.push(id);
    else out.set(messageId, [id]);
  };
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]!;
    if (m.pending || m.failed || m.system || m.threadIntro || m.messageKind === 'system') continue;
    const numericId = Number(m._id);
    live.forEach((lastRead, reader) => {
      // Never under the reader's own message: the event says how far they got, not who wrote what.
      if (numericId <= lastRead && !isSameUser(m.user?._id, reader)) add(String(m._id), reader);
    });
    m.readByUserIds?.forEach(reader => add(String(m._id), reader));
  }
  return out;
}

/**
 * Everyone who has seen `messageId` in a group: the members whose avatar sits under it or under any
 * later message (each member is placed once, at the newest message they read). `list` is oldest first.
 */
export function seenThrough(
  groupSeen: ReadonlyMap<string, string[]>,
  list: ReadonlyArray<ExtendedMessage>,
  messageId: string,
): string[] {
  const at = list.findIndex(m => String(m._id) === messageId);
  if (at < 0) return [...(groupSeen.get(messageId) ?? [])];
  const out: string[] = [];
  for (let k = at; k < list.length; k++) out.push(...(groupSeen.get(String(list[k]!._id)) ?? []));
  return out;
}

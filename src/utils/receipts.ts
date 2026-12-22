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

export function applyDelivered(list: ExtendedMessage[], me: string, ids: ReadonlySet<string>): ExtendedMessage[] {
  return raise(list, me, { state: 'delivered' }, m => ids.has(String(m._id)));
}

/** A fresh server list must not lose what a live event already told us (the server does not store "delivered"). */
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

export type ReceiptIndicator = 'sending' | 'sent' | 'delivered' | 'seen';

/**
 * Which mark sits under one of my messages (Messenger style): only my newest message shows its
 * progress; "seen" (their avatar) sits on the newest message they read. Groups stop at delivered,
 * because the server sends no per-member read positions.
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

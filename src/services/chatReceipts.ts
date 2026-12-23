/**
 * Per-chat read receipts switch: what this phone does with it. The server is the source of truth and
 * already withholds "Seen"; this also covers messages cached from before the switch was turned off.
 */

/** v1 Chat and v2 thread ids collide, so the generation is part of the key. */
export const chatReceiptsKey = (conversationId: string, v2: boolean): string =>
  `chat_receipts_off_${v2 ? 'v2' : 'v1'}_${conversationId}`;

type WithDelivery = { delivery?: { state: string } };

const masked = new WeakMap<object, object>();

/**
 * The message without its "Seen" state. The same input always gives the same object, because
 * message rows are memoized on identity. The original is left as it is, so turning receipts back on restores it.
 */
export function withoutSeen<T extends WithDelivery>(message: T): T {
  if (message.delivery?.state !== 'read') return message;
  let out = masked.get(message) as T | undefined;
  if (!out) {
    out = { ...message, delivery: undefined };
    masked.set(message, out);
  }
  return out;
}

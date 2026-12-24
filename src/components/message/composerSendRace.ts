/**
 * After a send, the app asks the text field to clear. Android ignores that request when the
 * person has already typed more in the meantime (it never throws away fresh typing), so the
 * field then reports the sent text with the new letters on the end. Left alone, the next send
 * repeated the old message glued to the new one ("Quick2Quick3").
 *
 * This removes the already-sent part for as long as the field keeps reporting it (Android keeps
 * ignoring corrections while letters are still arriving, and takes the corrected text once typing
 * pauses). It stays out of the way otherwise: the first report after a clear that worked is
 * shorter or different, which ends it.
 */
export type PendingClear = { text: string; at: number };

/** How long after a send a field report may still be the stale one. */
export const SEND_CLEAR_RACE_MS = 1500;

export function reconcileAfterSend(
  incoming: string,
  pending: PendingClear | null,
  now: number,
): { text: string; pending: PendingClear | null } {
  if (!pending || !pending.text) return { text: incoming, pending: null };
  if (now - pending.at > SEND_CLEAR_RACE_MS) return { text: incoming, pending: null };
  if (incoming.length > pending.text.length && incoming.startsWith(pending.text)) {
    return { text: incoming.slice(pending.text.length).replace(/^[ \t]+/, ''), pending };
  }
  return { text: incoming, pending: null };
}

/** Double-tap guard: blocks the same send twice, or the 👍 that replaces Send right after a send. */
export const SEND_GUARD_MS = 700;
export function isDoubleSend(
  text: string,
  last: { text: string; at: number } | null,
  now: number,
): boolean {
  if (!last || now - last.at >= SEND_GUARD_MS) return false;
  return text === '' || text === last.text;
}

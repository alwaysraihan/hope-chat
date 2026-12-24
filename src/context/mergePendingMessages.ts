import type { ExtendedMessage } from '../components/types/chat';

const ms = (d: unknown): number => {
  const t = d instanceof Date ? d.getTime() : new Date(d as string | number).getTime();
  return Number.isFinite(t) ? t : 0;
};

/**
 * Put messages the server hasn't confirmed back into a freshly loaded page.
 *
 * Messages still sending go after everything the server returned, in the order they were sent.
 * They used to be sorted in by time, but their time comes from the phone's clock and the
 * server's rows from the server's clock: on a phone a few seconds behind, a message being sent
 * jumped above messages already delivered. Failed ones keep their place by time.
 */
export function mergePendingMessages(
  fresh: ExtendedMessage[],
  kept: ExtendedMessage[],
): ExtendedMessage[] {
  if (kept.length === 0) return fresh;
  const failed = kept.filter(m => !m.pending);
  const sending = kept.filter(m => m.pending);
  const settled = failed.length
    ? [...fresh, ...failed].sort((a, b) => ms(a.createdAt) - ms(b.createdAt))
    : fresh;
  return [...settled, ...sending];
}

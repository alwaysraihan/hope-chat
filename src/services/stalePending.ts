import type { ExtendedMessage } from '../components/types/chat';

/** When this run of the app started. A send can only still be in flight if it began after this. */
export const APP_STARTED_AT = Date.now();

const ms = (d: unknown): number => {
  const t = d instanceof Date ? d.getTime() : new Date(d as string | number).getTime();
  return Number.isFinite(t) ? t : 0;
};

/**
 * A message saved as "sending" before this run of the app started was cut off when the app
 * closed: nothing will finish it. Shown as failed, it gets the retry button instead of a
 * spinner that never ends. Sends from this run are left alone, they may still be on their way.
 */
export function settleStalePending(
  msgs: ExtendedMessage[],
  startedAt: number = APP_STARTED_AT,
): ExtendedMessage[] {
  return msgs.map(m =>
    m.pending && ms(m.createdAt) < startedAt ? { ...m, pending: false, failed: true } : m,
  );
}

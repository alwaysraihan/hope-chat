/** Together with the first one. The phone keeps no more than this either (savedAccounts). */
const MAX_SHOWN = 5;

/**
 * Who the sign-in screen offers first. The account signed in to Hopenity on this phone wins, also when
 * it is saved here too; otherwise the last one used. Null means nobody: only then ask to sign in.
 */
export function signInChoices<T extends { userId: string }>(
  hopenityId: string | null,
  saved: T[],
): { primaryId: string | null; others: T[] } {
  const primaryId = hopenityId ?? saved[0]?.userId ?? null;
  return { primaryId, others: saved.filter(a => a.userId !== primaryId).slice(0, MAX_SHOWN - 1) };
}

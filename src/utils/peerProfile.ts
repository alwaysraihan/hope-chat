/** Pure helpers for opening a person's Hopenity profile. */
import { normalizeChatUserId } from './chatUserId';

/** https://hopenity.com/user/{username or user id}; null when there is nothing to open. */
export function hopenityProfileUrl(usernameOrId: string | number | null | undefined): string | null {
  const id = String(usernameOrId ?? '').trim();
  if (!id || id === 'unknown') return null;
  return `https://hopenity.com/user/${encodeURIComponent(id)}`;
}

/**
 * The other person's Hopenity user id. Falls back to the sender of a cached
 * message for a brand-new chat whose directory row has no peer id yet. Never
 * the conversation id: Hopenity has no profile under it.
 */
export function resolvePeerHopenityId(
  peerUserId: string | number | null | undefined,
  cached: ReadonlyArray<{ user?: { _id?: string | number } }>,
  localUserId: string | number | null | undefined,
): string | undefined {
  if (peerUserId) return String(peerUserId);
  const localId = normalizeChatUserId(localUserId) || String(localUserId ?? '');
  for (const m of cached) {
    const uid = normalizeChatUserId(m.user?._id);
    if (uid && uid !== 'unknown' && uid !== localId) return uid;
  }
  return undefined;
}

/** The username of exactly this user among people-search results. */
export function usernameFor(userId: string, results: unknown): string | undefined {
  if (!Array.isArray(results)) return undefined;
  const hit = results.find(u => String(u?.user_id) === String(userId));
  const username = typeof hit?.username === 'string' ? hit.username.trim() : '';
  return username || undefined;
}

/**
 * Hopenity friends list — backs the "Friends" filter on the chat list.
 *
 * Same backend as the rest of the app (donations, premium-calls). The row shape
 * varies by endpoint version: some builds nest the person under `user`, some
 * return them flat, and the id arrives as `user_id`, `userId` or `id` — so
 * normalise defensively rather than trusting one shape.
 */

import { API_BASE_URL } from '../config/env';

export type HopenityFriend = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  username?: string;
};

function pickString(...vals: unknown[]): string | undefined {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return undefined;
}

function normalizeFriend(raw: Record<string, unknown>): HopenityFriend | null {
  const nested = (raw.user ?? {}) as Record<string, unknown>;
  const src = { ...nested, ...raw };

  const userId = pickString(src.user_id, src.userId, src.id);
  if (!userId) return null;

  const name =
    pickString(
      src.full_name,
      src.fullName,
      src.display_name,
      src.displayName,
      src.name,
      src.username,
    ) ?? 'Friend';

  return {
    userId,
    name,
    // The live payload nests the person under `user` and names the avatar
    // `image` — not profile_photo. Keep the other spellings for older shapes.
    avatarUrl:
      pickString(
        src.image,
        src.profile_photo,
        src.profilePhoto,
        src.avatar,
        src.avatarUrl,
      ) ?? null,
    username: pickString(src.username),
  };
}

export type FriendsPage = {
  friends: HopenityFriend[];
  /** Server total when it reports one — lets the caller stop paging. */
  total?: number;
};

/** Like fetchMyFriends, but rejects when the request fails so a screen can show an error instead of "no friends". */
export async function fetchMyFriendsOrThrow(
  currentUserId: string,
  token: string | null,
  params?: { limit?: number; offset?: number },
): Promise<FriendsPage> {
  if (!currentUserId) return { friends: [] };

  const sp = new URLSearchParams({ userId: String(currentUserId) });
  if (params?.limit != null) sp.set('limit', String(params.limit));
  if (params?.offset != null) sp.set('offset', String(params.offset));

  {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/friendships/friends?${sp.toString()}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : undefined },
    );
    if (!res.ok) throw new Error(`friends ${res.status}`);

    const json = await res.json();
    const payload = json?.responseObject ?? json;
    const rows: unknown = Array.isArray(payload?.friends)
      ? payload.friends
      : Array.isArray(payload)
        ? payload
        : [];

    if (!Array.isArray(rows)) throw new Error('friends: bad payload');

    return {
      friends: rows
        .map(r => normalizeFriend((r ?? {}) as Record<string, unknown>))
        .filter((f): f is HopenityFriend => f != null),
      total: typeof payload?.total === 'number' ? payload.total : undefined,
    };
  }
}

export async function fetchMyFriends(
  currentUserId: string,
  token: string | null,
  params?: { limit?: number; offset?: number },
): Promise<FriendsPage> {
  try {
    return await fetchMyFriendsOrThrow(currentUserId, token, params);
  } catch {
    return { friends: [] };
  }
}

/**
 * Relationship with one user: 'ACCEPTED' (friends), 'PENDING', 'NONE', … or
 * null when it couldn't be determined (offline / error) — callers must not
 * treat null as "friends".
 */
export async function fetchFriendshipStatus(
  userId: string,
  token: string | null,
): Promise<string | null> {
  if (!userId || !token) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/friendships/status/${encodeURIComponent(userId)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) return null;
    const json = await res.json();
    const payload = json?.responseObject ?? json;
    return typeof payload?.status === 'string' ? payload.status.toUpperCase() : null;
  } catch {
    return null;
  }
}

export type Friendship = {
  /** 'ACCEPTED', 'PENDING' or 'NONE'. */
  status: string;
  id?: number;
  requesterId?: string;
};

/** The relationship row with one user. Null when it couldn't be read. */
export async function fetchFriendship(userId: string, token: string | null): Promise<Friendship | null> {
  if (!userId || !token) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/friendships/status/${encodeURIComponent(userId)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (res.status === 404) return { status: 'NONE' };
    if (!res.ok) return null;
    const json = await res.json();
    const row = json?.responseObject ?? json;
    if (typeof row?.status !== 'string') return null;
    return {
      status: row.status.toUpperCase(),
      id: typeof row.id === 'number' ? row.id : undefined,
      requesterId: typeof row.requesterId === 'string' ? row.requesterId : undefined,
    };
  } catch {
    return null;
  }
}

export type FriendRequestResult = 'friends' | 'removed';

/**
 * Accept or reject a friend request from `actorUserId`. Resolves with what is now
 * true (also when it was already handled elsewhere); throws when nothing changed
 * and the request is still waiting.
 */
export async function respondToFriendRequest(p: {
  action: 'accept' | 'reject';
  actorUserId: string;
  friendshipId?: number | null;
  token: string | null;
}): Promise<FriendRequestResult> {
  const { action, actorUserId, token } = p;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const accept = async (friendshipId: number) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/friendships/accept`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ friendshipId }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  if (action === 'accept' && p.friendshipId && (await accept(p.friendshipId))) return 'friends';

  // Reject always looks first: DELETE on an accepted row would unfriend them.
  const now = await fetchFriendship(actorUserId, token);
  if (!now) throw new Error('friend request: status unknown');
  if (now.status === 'ACCEPTED') return 'friends';
  const theirs = now.status === 'PENDING' && (!now.requesterId || now.requesterId === actorUserId);
  if (!theirs || !now.id) {
    if (now.status === 'PENDING' && !now.id) throw new Error('friend request: no id');
    return 'removed';
  }
  if (action === 'accept') {
    if (await accept(now.id)) return 'friends';
  } else {
    const res = await fetch(`${API_BASE_URL}/api/v1/friendships/${now.id}`, { method: 'DELETE', headers });
    if (res.ok || res.status === 404) return 'removed';
  }
  throw new Error('friend request: refused');
}

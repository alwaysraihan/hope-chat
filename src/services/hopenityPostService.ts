/**
 * Hopenity post lookup — backs the in-chat preview card for hopenity.com links.
 *
 * `/api/v1/posts/:id` is public (no auth), so a shared post previews even for a
 * signed-out reader. No token is sent, so only public posts are ever shown (or
 * cached). Responses are memoised by post id for the session: the same link is
 * commonly re-rendered as the thread scrolls, and each render would otherwise
 * refetch.
 */

import { API_BASE_URL } from '../config/env';

export type HopenityPost = {
  id: string;
  caption: string;
  /** Poster image: video thumbnail, or the image itself. */
  thumbnailUrl: string | null;
  mediaType: 'VIDEO' | 'IMAGE' | 'TEXT' | string;
  /** Playable stream of a video post. */
  videoUrl?: string | null;
  /** Width / height of the media, when the server knows it. */
  aspectRatio?: number | null;
  /** Marked sensitive or 18+: the media is not shown here. */
  sensitive?: boolean;
  authorName: string | null;
  authorAvatar: string | null;
  authorVerified?: boolean;
  likeCount?: number;
  commentCount?: number;
  /** Set when the post is a hangout (a real-life meetup). */
  hangout?: PostHangout | null;
};

export type PostHangout = {
  title: string;
  category: string | null;
  coverUrl: string | null;
  startsAt: string;
  durationMinutes: number | null;
  areaName: string | null;
  spots: number | null;
  going: number;
  cancelled: boolean;
};

function hangoutOf(v: unknown): PostHangout | null {
  if (!v || typeof v !== 'object') return null;
  const h = v as Record<string, unknown>;
  const title = str(h.title);
  const startsAt = str(h.startsAt);
  if (!title || !startsAt) return null;
  const count = (h._count ?? {}) as Record<string, unknown>;
  return {
    title,
    category: str(h.category),
    coverUrl: str(h.coverUrl),
    startsAt,
    durationMinutes: num(h.durationMinutes) ?? null,
    areaName: str(h.areaName),
    spots: num(h.spots) ?? null,
    going: num(count.requests) ?? 0,
    cancelled: h.cancelledAt != null,
  };
}

const cache = new Map<string, HopenityPost | null>();
const inFlight = new Map<string, Promise<HopenityPost | null>>();
const TIMEOUT_MS = 10000;

/** What the cache already knows: undefined when the post was not looked up yet. */
export function peekHopenityPost(postId: string): HopenityPost | null | undefined {
  return cache.get(String(postId));
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function fetchHopenityPost(
  postId: string,
): Promise<HopenityPost | null> {
  const key = String(postId);
  if (cache.has(key)) return Promise.resolve(cache.get(key) ?? null);
  const running = inFlight.get(key);
  if (running) return running;
  const request = load(key).finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

async function load(key: string): Promise<HopenityPost | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/posts/${encodeURIComponent(key)}`, { signal: abort.signal });
    if (!res.ok) {
      // Only "not there for you" is remembered; a busy or failing server is asked again next time.
      if (res.status === 403 || res.status === 404 || res.status === 410) cache.set(key, null);
      return null;
    }

    const json = await res.json();
    const p = (json?.responseObject ?? json?.data ?? json) as Record<string, unknown>;
    if (!p || typeof p !== 'object' || p.id == null) {
      cache.set(key, null);
      return null;
    }

    const user = (p.user ?? p.author ?? {}) as Record<string, unknown>;
    const page = (p.page ?? {}) as Record<string, unknown>;
    const mediaType = str(p.media_type) ?? str(p.mediaType) ?? 'TEXT';
    const mediaUrl = str(p.media_url) ?? str(p.mediaUrl);

    const width = num(p.media_width);
    const height = num(p.media_height);
    const sensitive = p.is_sensitive === true || p.is_18_plus === true;

    const post: HopenityPost = {
      id: key,
      caption: str(p.content) ?? str(p.caption) ?? str(p.text) ?? '',
      // A video's media_url is an .m3u8 manifest — never usable as an <Image>
      // source, so fall back to the thumbnail and show a play affordance.
      thumbnailUrl:
        str(p.thumbnail_url) ??
        str(p.thumbnailUrl) ??
        (mediaType === 'IMAGE' ? mediaUrl : null),
      mediaType,
      videoUrl: mediaType === 'VIDEO' ? mediaUrl : null,
      aspectRatio: width && height ? width / height : null,
      sensitive,
      authorName: str(page.name) ?? str(user.name) ?? null,
      authorAvatar: str(page.image) ?? str(user.image) ?? null,
      authorVerified: (p.page ? page.is_verified : user.is_verified) === true,
      likeCount: num(p.like_count) ?? num(p.likeCount),
      commentCount: num(p.comment_count) ?? num(p.commentCount),
      hangout: hangoutOf(p.hangout),
    };

    cache.set(key, post);
    return post;
  } catch {
    // Don't cache transient network failures — a retry on the next render is fine.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

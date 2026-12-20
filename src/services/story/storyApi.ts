import { API_BASE_URL } from '../../config/env';
import type { StoryRing } from '../../data/storyFeedCache';
import { isStoryDeletedLocally } from './storyEvents';
import type { StoryInteractive } from './storyHopenityApi';

/**
 * Mirrors the Hopenity StoryGroup/StoryItem shapes from StoryApi.ts.
 * The API returns:
 *   { responseObject: { stories: StoryGroup[] } }
 * where each StoryGroup has a `user` and a nested `stories` array.
 */
type ApiStoryUser = {
  id?: string | number;
  user_id?: string | number;
  name?: string;
  image?: string | null;
  profile_image?: string | null;
  isPage?: boolean;
  is_verified?: boolean;
  username?: string | null;
};

type ApiStoryItem = {
  id?: string | number;
  type?: string;
  media_url?: string | null;
  thumbnail_url?: string | null;
  content?: string | null;
  background_color?: string | null;
  created_at?: string;
  expires_at?: string;
  is_viewed?: boolean;
  music_url?: string | null;
  duration?: number;
  createdAt?: string;
  music?: Record<string, unknown> | null;
  interactive?: StoryInteractive | null;
  view_count?: number;
  reaction_count?: number;
};

/** Fields the story viewer needs beyond what the rings strip uses (music, sticker, counters, time). */
function extraSlideFields(s: ApiStoryItem) {
  return {
    createdAt: pickStr(s.created_at, s.createdAt) || null,
    music: s.music && typeof s.music === 'object' ? s.music : null,
    musicUrl: pickStr(s.music_url) || null,
    interactive: s.interactive ?? null,
    viewCount: typeof s.view_count === 'number' ? s.view_count : undefined,
    reactionCount: typeof s.reaction_count === 'number' ? s.reaction_count : undefined,
  };
}

type ApiStoryGroup = {
  user?: ApiStoryUser;
  stories?: ApiStoryItem[];
};

function pickStr(...vals: (string | number | null | undefined)[]): string {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && !isNaN(v)) return String(v);
  }
  return '';
}

/**
 * Fetch story feed from the Hopenity API.
 * Endpoint: GET /api/v1/stories
 * Response shape: { responseObject: { stories: StoryGroup[] } }
 */
/** Rejects when the feed cannot be loaded, so a screen can show an error instead of "no stories". */
export async function fetchStoryFeedOrThrow(token: string | null): Promise<StoryRing[]> {
  if (!token) return [];
  {
    const base = API_BASE_URL.replace(/\/+$/, '');
    const res = await fetch(`${base}/api/v1/stories?limit=30&page=1`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`stories ${res.status}`);
    const json = await res.json();

    // The API wraps groups under responseObject.stories (an array of StoryGroup).
    const groups: ApiStoryGroup[] =
      json?.responseObject?.stories ??
      json?.data?.stories ??
      json?.stories ??
      [];

    if (!Array.isArray(groups) || groups.length === 0) return [];

    const rings: StoryRing[] = [];

    for (const group of groups) {
      const user = group.user ?? {};
      const isPage = !!user.isPage;
      const authorId = pickStr(user.id);
      const authorPublicId = pickStr(user.user_id);
      // Page ids and user ids live in different tables and can collide, so the
      // ring key is namespaced by author kind.
      const uid = `${isPage ? 'page' : 'user'}_${
        authorId || authorPublicId || String(Math.random())
      }`;
      const name = pickStr(user.name) || 'Friend';
      const avatar = pickStr(user.image, user.profile_image) || null;

      const storyItems = Array.isArray(group.stories) ? group.stories : [];

      // Build slides — a TEXT story has no media_url/thumbnail_url at all (just
      // content + background_color), so it must not be filtered out purely for
      // lacking a `uri` the way an actually-broken photo/video upload would be.
      const slides = storyItems
        .map(s => {
          const storyType = String(s.type ?? '').toUpperCase();
          const isVideo = storyType === 'VIDEO';
          const isText = storyType === 'TEXT';

          if (isText) {
            return {
              id: pickStr(s.id) || `${uid}_${Date.now()}`,
              uri: '',
              type: 'text' as const,
              text: s.content ?? '',
              backgroundColor: pickStr(s.background_color) || '#0084FF',
              durationMs: typeof s.duration === 'number' && s.duration > 0
                ? s.duration
                : 5000,
              expiresAt: pickStr(s.expires_at) || null,
              isViewed: !!s.is_viewed,
              ...extraSlideFields(s),
            };
          }

          // For video: prefer the direct video URL, fall back to thumbnail for display.
          // For images: use media_url then thumbnail_url.
          const uri = pickStr(s.media_url, s.thumbnail_url);
          // Videos need a poster: the grid renders an <Image>, which cannot
          // draw an mp4 URL.
          const thumbUri = isVideo
            ? pickStr(s.thumbnail_url) || null
            : pickStr(s.thumbnail_url, s.media_url) || null;

          if (!uri) return null; // genuinely broken upload — no media and no cover
          return {
            id: pickStr(s.id) || `${uid}_${Date.now()}`,
            uri,
            thumbUri,
            type: isVideo ? ('video' as const) : ('image' as const),
            durationMs: typeof s.duration === 'number' && s.duration > 0
              ? s.duration
              : isVideo ? 15000 : 5000,
            expiresAt: pickStr(s.expires_at) || null,
            isViewed: !!s.is_viewed,
            ...extraSlideFields(s),
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null)
        // The feed listing endpoint can keep serving a story for a while
        // after it's deleted (confirmed live: /stories/:id/details 404s
        // immediately, but /stories itself lags) — locally-known deletions
        // are filtered out here so that backend lag never leaks into the UI.
        .filter(s => !isStoryDeletedLocally(s.id));

      if (slides.length === 0) continue;

      rings.push({
        id: uid,
        name,
        avatarUri: avatar ?? undefined,
        slides,
        isPage,
        authorId: authorId || undefined,
        authorPublicId: authorPublicId || undefined,
        isVerified: !!user.is_verified,
        authorUsername: pickStr(user.username) || undefined,
      });
    }

    return rings;
  }
}

export async function fetchStoryFeed(token: string | null): Promise<StoryRing[]> {
  try {
    return await fetchStoryFeedOrThrow(token);
  } catch {
    return [];
  }
}

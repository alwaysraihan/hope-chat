import type { StoryRing } from '../../../data/storyFeedCache';
import type { StoryInteractive } from '../../../services/story/storyHopenityApi';

/**
 * The viewer works on Hopenity's StoryGroup shape (`{ user, stories }` from GET /api/v1/stories). HopeChat hands it
 * StoryRings (src/data/storyFeedCache), so each ring is turned back into that shape here.
 */
export type StoryViewerItem = {
  id: string;
  type: 'PHOTO' | 'VIDEO' | 'TEXT';
  media_url?: string | null;
  thumbnail_url?: string | null;
  content?: string | null;
  background_color?: string | null;
  created_at?: string | null;
  music?: Record<string, unknown> | null;
  music_url?: string | null;
  interactive?: StoryInteractive | null;
  view_count?: number;
  reaction_count?: number;
};

export type StoryViewerGroup = {
  /** The ring this group came from. */
  ringId: string;
  user: {
    id?: string;
    user_id?: string;
    name?: string;
    image?: string | null;
    isPage?: boolean;
    is_verified?: boolean;
    username?: string;
    /** Mine (or the active page's): delete + insights instead of reply / react. */
    isOwn: boolean;
  };
  stories: StoryViewerItem[];
};

const isExpired = (expiresAt?: string | null) => !!expiresAt && new Date(expiresAt).getTime() < Date.now();

export function ringToGroup(ring: StoryRing, isOwn: boolean): StoryViewerGroup {
  return {
    ringId: ring.id,
    user: {
      id: ring.authorId,
      user_id: ring.authorPublicId ?? ring.authorId,
      name: ring.name,
      image: ring.avatarUri ?? null,
      isPage: !!ring.isPage,
      is_verified: !!ring.isVerified,
      username: ring.authorUsername,
      isOwn,
    },
    // An expired story is no longer viewable (the old viewer showed "Story unavailable" for it).
    stories: ring.slides
      .filter(s => !isExpired(s.expiresAt))
      .map(s => ({
        id: s.id,
        type: s.type === 'text' ? 'TEXT' : s.type === 'video' ? 'VIDEO' : 'PHOTO',
        media_url: s.type === 'text' ? null : s.uri || null,
        thumbnail_url: s.type === 'video' ? (s.thumbUri ?? null) : (s.thumbUri ?? s.uri ?? null),
        content: s.text ?? null,
        background_color: s.backgroundColor ?? null,
        created_at: s.createdAt ?? null,
        music: s.music ?? null,
        music_url: s.musicUrl ?? null,
        interactive: s.interactive ?? null,
        view_count: s.viewCount,
        reaction_count: s.reactionCount,
      })),
  };
}

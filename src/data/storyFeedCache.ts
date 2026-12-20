/** In-memory payload for StoryViewer navigation (avoid huge route params). */
export type StorySlide = {
  id: string;
  /** Empty for a 'text' slide — it has no media, just `text` + `backgroundColor`. */
  uri: string;
  durationMs: number;
  /** 'video'/'image' point to `uri`; 'text' renders `text` on `backgroundColor` instead. */
  type?: 'image' | 'video' | 'text';
  /** Poster image for video slides — used for grid covers, where `uri` is unrenderable. */
  thumbUri?: string | null;
  /** ISO timestamp from the backend — a story past this is no longer viewable. */
  expiresAt?: string | null;
  /** Content for a 'text' slide. */
  text?: string | null;
  backgroundColor?: string | null;
  /** From the feed API — drives the seen/unseen ring color in the strip. */
  isViewed?: boolean;
  /** ISO timestamp the story was posted (the viewer shows "5m ago"). */
  createdAt?: string | null;
  /** The story's music, as the feed API sends it (`music` object: audio_url, title, artist, status…). */
  music?: Record<string, unknown> | null;
  /** Direct music URL some stories carry instead of a `music` object. */
  musicUrl?: string | null;
  /** Poll / question / Chithi sticker drawn over the story (see services/story/storyHopenityApi). */
  interactive?: import('../services/story/storyHopenityApi').StoryInteractive | null;
  /** Owner-side counters from the feed API. */
  viewCount?: number;
  reactionCount?: number;
};

export type StoryRing = {
  id: string;
  name: string;
  avatarUri?: string | null;
  slides: StorySlide[];
  /** True when the ring belongs to a Page rather than a personal account. */
  isPage?: boolean;
  /** Numeric/DB id of the author (page id for pages, user id otherwise). */
  authorId?: string;
  /** Public id of the author (page_id for pages, user_id otherwise). */
  authorPublicId?: string;
  isVerified?: boolean;
  /** @username of the author (the viewer's Chithi sticker opens hopenity.com/chithi/<username>). */
  authorUsername?: string;
};

let cachedRings: StoryRing[] = [];

export function setStoryFeedRings(next: StoryRing[]): void {
  cachedRings = next;
}

export function getStoryFeedRings(): StoryRing[] {
  return cachedRings;
}

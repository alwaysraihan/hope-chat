import { API_BASE_URL } from '../../config/env';

/**
 * The parts of Hopenity's StoryApi / MusicApi / StickersApi / ApplicationConfigApi that the ported story viewer and
 * composer call, on the same backend endpoints, written with HopeChat's fetch + bearer token pattern.
 */

const base = () => API_BASE_URL.replace(/\/+$/, '');

const authHeaders = (token?: string | null): Record<string, string> =>
  token ? { Authorization: `Bearer ${token}` } : {};

async function getJson<T = any>(url: string, token?: string | null): Promise<T> {
  const res = await fetch(url, { headers: authHeaders(token) });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (json as any)?.message ?? `Request failed (${res.status})`;
    throw new Error(String(message));
  }
  return json as T;
}

async function postJson<T = any>(url: string, body: unknown, token?: string | null): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (json as any)?.message ?? `Request failed (${res.status})`;
    throw new Error(String(message));
  }
  return json as T;
}

// ─── Media URLs ──────────────────────────────────────────────────────────────

const DEFAULT_CDN_BASE_URL = 'https://hopenity.nikolacdn.com';
const CDN_BASE_URLS = [DEFAULT_CDN_BASE_URL, 'https://cdn.hopenity.com'];
const CDN_TAG = /^cdn(\d+):(.+)$/i;

/** Hopenity's resolveImageUrl: absolute URLs as they are; a relative (or `cdnN:` tagged) path on its CDN. */
export function resolveImageUrl(url: string | null | undefined, cdnNo?: number | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  let path = trimmed;
  let no = Number(cdnNo) || 1;
  const tag = CDN_TAG.exec(trimmed);
  if (tag) {
    no = Number(tag[1]) || 1;
    path = tag[2];
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return path;
  const cdn = CDN_BASE_URLS[no - 1] ?? DEFAULT_CDN_BASE_URL;
  return `${cdn}${path.startsWith('/') ? path : `/${path}`}`;
}

// ─── Stories ─────────────────────────────────────────────────────────────────

/** y is where the card sits, as a fraction of the story's height. */
export type StoryInteractive =
  | { type: 'POLL'; question: string; options: [string, string]; y: number }
  | { type: 'QUESTION'; question: string; y: number }
  | { type: 'CHITHI'; y: number };

export interface StoryResponseSummary {
  counts: number[];
  total: number;
  mine: { option: number | null; text: string | null } | null;
  /** Only the story's author receives these. */
  answers: Array<{ id: number; text: string; user: { name: string; image?: string | null } }>;
}

export interface StoryViewer {
  user_id?: string | number;
  user?: { user_id?: string; name?: string; image?: string | null; cdn_no?: number | null };
  viewed_at?: string;
}

export interface StoryReaction {
  user_id?: string | number;
  user?: { user_id?: string; name?: string; image?: string | null; cdn_no?: number | null };
  reaction?: string;
  reacted_at?: string;
}

export type StoryReactionType = 'LOVE' | 'WOW' | 'CARE' | 'HAHA' | 'ANGRY' | 'SAD' | 'VICTORY';

/** GET /api/v1/stories/:id/viewers (owner only). */
export const fetchStoryViewersList = (
  storyId: number | string,
  token?: string | null,
): Promise<{ success?: boolean; responseObject?: StoryViewer[]; message?: string }> =>
  getJson(`${base()}/api/v1/stories/${encodeURIComponent(String(storyId))}/viewers`, token);

/** GET /api/v1/stories/:id/reactions (owner only). */
export const fetchStoryReactionsList = (
  storyId: number | string,
  token?: string | null,
): Promise<{ success?: boolean; responseObject?: StoryReaction[]; message?: string }> =>
  getJson(`${base()}/api/v1/stories/${encodeURIComponent(String(storyId))}/reactions`, token);

export const fetchStoryResponses = async (
  storyId: number | string,
  token: string,
): Promise<StoryResponseSummary | null> => {
  const res = await getJson<{ success?: boolean; responseObject?: StoryResponseSummary }>(
    `${base()}/api/v1/stories/${encodeURIComponent(String(storyId))}/responses`,
    token,
  );
  return res?.success ? (res.responseObject ?? null) : null;
};

export const sendStoryResponse = async (
  storyId: number | string,
  body: { option?: number; text?: string },
  token: string,
): Promise<StoryResponseSummary | null> => {
  const res = await postJson<{ success?: boolean; responseObject?: StoryResponseSummary }>(
    `${base()}/api/v1/stories/${encodeURIComponent(String(storyId))}/responses`,
    body,
    token,
  );
  return res?.success ? (res.responseObject ?? null) : null;
};

export interface CreateStoryPayload {
  interactive?: StoryInteractive | null;
  type: 'PHOTO' | 'VIDEO' | 'TEXT';
  path?: string;
  mimeType?: string;
  fileName?: string;
  /** For TEXT type: text content */
  content?: string;
  /** For TEXT type: background color hex */
  backgroundColor?: string;
  musicId?: number | string;
  musicUrl?: string;
  visibility?: 'PUBLIC' | 'FRIENDS' | 'CIRCLE';
  /** For PHOTO/TEXT with music: duration in ms so the story stays until the music finishes. */
  duration?: number;
  pageId?: number | string;
}

export interface CreateStoryResponse {
  success?: boolean;
  responseObject?: any;
  message?: string;
}

function storyMimeAndExt(type: 'PHOTO' | 'VIDEO', mimeType?: string): { mime: string; ext: string } {
  if (type === 'VIDEO') {
    const m = (mimeType ?? '').toLowerCase();
    if (m.includes('quicktime') || m.includes('mov')) return { mime: 'video/quicktime', ext: 'mov' };
    if (m.includes('webm')) return { mime: 'video/webm', ext: 'webm' };
    return { mime: 'video/mp4', ext: 'mp4' };
  }
  return { mime: 'image/jpeg', ext: 'jpg' };
}

/** POST /api/v1/stories, as Hopenity's createStory builds it (multipart for every type). */
export const createStory = async (
  payload: CreateStoryPayload,
  token?: string | null,
): Promise<CreateStoryResponse> => {
  const formData = new FormData();
  formData.append('type', payload.type);
  const privacy =
    payload.visibility === 'PUBLIC' ? 'PUBLIC' : payload.visibility === 'CIRCLE' ? 'CIRCLE' : 'FRIENDS_ONLY';
  formData.append('privacy', privacy);
  if (payload.interactive) formData.append('interactive', JSON.stringify(payload.interactive));

  if (payload.musicId != null && payload.musicId !== '') formData.append('musicId', String(payload.musicId));
  if (payload.musicUrl && typeof payload.musicUrl === 'string' && payload.musicUrl.trim())
    formData.append('music_url', payload.musicUrl.trim());
  if (payload.duration != null && payload.duration > 0) formData.append('duration', String(payload.duration));

  if (payload.type === 'TEXT') {
    const content = (payload.content ?? '').trim();
    if (!content) return { success: false, message: 'No text content provided' };
    formData.append('content', content);
    if (payload.backgroundColor) formData.append('background_color', payload.backgroundColor);
  } else {
    const path = (payload.path ?? '').trim();
    if (!path) return { success: false, message: 'No media path provided' };
    const { mime, ext } = storyMimeAndExt(payload.type, payload.mimeType);
    const uri = /^[a-z][a-z0-9+.-]*:/i.test(path) ? path : `file://${path}`;
    formData.append('media', {
      uri,
      type: payload.type === 'VIDEO' ? mime : 'image/jpeg',
      name: payload.fileName && /\.[a-z0-9]+$/i.test(payload.fileName) ? payload.fileName : `story_${Date.now()}.${ext}`,
    } as any);
  }

  if (payload.pageId != null && payload.pageId !== '') formData.append('pageId', String(payload.pageId));

  try {
    const res = await fetch(`${base()}/api/v1/stories`, {
      method: 'POST',
      headers: authHeaders(token),
      body: formData,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) return { success: false, message: json?.message ?? 'Failed to share story' };
    return { success: json?.success ?? true, responseObject: json?.responseObject, message: json?.message };
  } catch (err: any) {
    return { success: false, message: typeof err?.message === 'string' ? err.message : 'Failed to share story' };
  }
};

// ─── Music ───────────────────────────────────────────────────────────────────

export interface MusicItem {
  id?: number | string;
  music_id?: string;
  audio?: string;
  audio_url?: string;
  title?: string;
  artist?: string | null;
  image?: string;
  cover?: string;
  thumbnail?: string;
  timeFrame?: string;
  duration?: string | number;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAUSED';
  is_original_audio?: boolean;
  trending_rank?: number | null;
  user?: { id?: number | string; user_id?: string; name?: string; image?: string; is_verified?: boolean };
  sourcePost?: { id?: number | string; post_id?: string; content?: string; media_url?: string; thumbnail_url?: string };
}

export interface MusicItemDisplay {
  id?: number | string;
  musicKey?: string;
  audio: string;
  title: string;
  cover: string;
  timeFrame: string;
  artist?: string;
}

export const DEFAULT_MUSIC_IMAGE = 'https://hopenitymedia.b-cdn.net/uploads/unnamed.png';

export function mapMusicItemToDisplay(item: MusicItem, defaultImage: string = DEFAULT_MUSIC_IMAGE): MusicItemDisplay {
  const rawAudio = item.audio ?? item.audio_url ?? '';
  const audio = rawAudio && !rawAudio.startsWith('http') ? resolveImageUrl(rawAudio) || rawAudio : rawAudio;
  const rawCover =
    item.sourcePost?.thumbnail_url ??
    item.sourcePost?.media_url ??
    item.thumbnail ??
    item.image ??
    item.cover ??
    item.user?.image ??
    defaultImage;
  const cover = rawCover && !rawCover.startsWith('http') ? resolveImageUrl(rawCover) || rawCover : rawCover;
  const title = item.title?.trim() || item.sourcePost?.content?.trim() || 'Unknown Track';
  return {
    id: item.id,
    musicKey: item.music_id,
    audio,
    title,
    cover,
    timeFrame: item.timeFrame ?? (typeof item.duration === 'string' ? item.duration : undefined) ?? '0:00',
    artist: (item.artist ?? '').trim() || item.user?.name || '',
  };
}

export interface MusicListResponse {
  success?: boolean;
  responseObject?: MusicItem[];
  hasMore?: boolean;
  message?: string;
}

async function fetchMusicFromEndpoint(
  endpoint: string,
  params: { limit?: number; offset?: number; search?: string },
  token?: string | null,
): Promise<MusicListResponse> {
  const searchParams = new URLSearchParams();
  if (params.limit != null) searchParams.set('limit', String(params.limit));
  if (params.offset != null) searchParams.set('offset', String(params.offset));
  if (params.search) searchParams.set('search', params.search);
  if (params.search) searchParams.set('q', params.search);
  const data: any = await getJson(`${base()}${endpoint}?${searchParams.toString()}`, token);
  const items =
    data?.responseObject?.music ??
    data?.responseObject ??
    data?.data ??
    data?.items ??
    data?.tracks ??
    data?.songs ??
    (Array.isArray(data) ? data : []);
  const arr = Array.isArray(items) ? items : (items?.results ?? items?.list ?? items?.music ?? []);
  const hasMore =
    data?.hasMore ?? data?.pagination?.hasMore ?? (Array.isArray(arr) && arr.length >= (params.limit ?? 20));
  return { ...data, responseObject: Array.isArray(arr) ? arr : [], hasMore };
}

/** Hopenity's fetchMusicList: /music/list, then /music/tracks, then /music. */
export const fetchMusicList = async (
  params: { limit?: number; offset?: number; search?: string } = {},
  token?: string | null,
): Promise<MusicListResponse> => {
  for (const endpoint of ['/api/v1/music/list', '/api/v1/music/tracks', '/api/v1/music']) {
    try {
      const res = await fetchMusicFromEndpoint(endpoint, params, token);
      if (res && res.success !== false) return res;
    } catch (err: any) {
      if (err?.message?.includes('401')) throw err;
    }
  }
  return { responseObject: [], hasMore: false };
};

// ─── Stickers ────────────────────────────────────────────────────────────────

/** Sticker library managed from admin (server: api/v1/stickers). */
export interface LibrarySticker {
  id: number;
  /** IMAGE has a url; TEXT is a word the app draws in `color`. */
  kind: 'IMAGE' | 'TEXT';
  url: string | null;
  text: string | null;
  color: string | null;
  keywords: string;
}

export interface StickerPack {
  id: number;
  name: string;
  nameBn: string | null;
  stickers: LibrarySticker[];
}

export const fetchStickerLibrary = (): Promise<{
  success?: boolean;
  responseObject?: { version: string; packs: StickerPack[] };
}> => getJson(`${base()}/api/v1/stickers`);

// ─── App config ──────────────────────────────────────────────────────────────

let interactiveEnabled: boolean | null = null;
let interactiveInFlight: Promise<boolean> | null = null;

/** features.storyInteractive from /api/v1/app/config: the server stores poll / question / Chithi stickers. */
export const fetchStoryInteractiveEnabled = (): Promise<boolean> => {
  if (interactiveEnabled != null) return Promise.resolve(interactiveEnabled);
  interactiveInFlight =
    interactiveInFlight ??
    getJson(`${base()}/api/v1/app/config?_ts=${Date.now()}`)
      .then((json: any) => {
        const result = json?.responseObject ?? json;
        interactiveEnabled = result?.features?.storyInteractive === true;
        return interactiveEnabled;
      })
      .catch(() => false)
      .finally(() => {
        interactiveInFlight = null;
      });
  return interactiveInFlight;
};

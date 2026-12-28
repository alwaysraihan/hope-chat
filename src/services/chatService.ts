import { readOwnTimer, timerKey } from './disappearing';
import RNFS from 'react-native-fs';
import { Image as ImageCompressor } from 'react-native-compressor';
import { sealFile } from './e2ee/encryptedMedia';
import { chatSupportsEncryptedMedia } from './e2ee/sealForChat';
import { isEmptyRequest } from './messageRequests';
import { API_BASE_URL } from '../config/env';
import { removeChatIndex } from './search/searchIndexStore';
import { callSocket } from './callSocket';
import { formatClock12h } from '../utils/formatLastSeen';

// v2/chats returns both DMs and group chats; v1/chats returns DMs only.
const CHAT_LIST_ENDPOINT = '/api/v2/chats';
const V1_CHAT_LIST_ENDPOINT = '/api/v1/chats';

export type HopenityChatItem = {
  /** Set by the server on the chat of a booking or Hope Wish. */
  booking?: { id: number; isHopeWish?: boolean; ended?: boolean } | null;
  id?: string | number;
  /** Some API builds expose peer presence on the chat row */
  peerOnline?: boolean;
  isPeerOnline?: boolean;
  peerLastSeen?: string | number | null;
  lastSeen?: string | number | null;
  last_seen?: string | number | null;
  userAId?: string;
  userAProfileType?: 'USER' | 'PAGE';
  userBProfileType?: 'USER' | 'PAGE';
  userA?: {
    user_id?: string;
    name?: string;
    image?: string | null;
    isOnline?: boolean;
    online?: boolean;
    lastSeen?: string | number | null;
    last_seen?: string | number | null;
    lastActiveAt?: string | number | null;
    is_verified?: boolean;
    peerHasActiveStory?: boolean;
    peer_has_active_story?: boolean;
    hasActiveStory?: boolean;
    has_active_story?: boolean;
    peerStoryCount?: number;
    peer_story_count?: number;
    unviewedStoryCount?: number;
    unviewed_story_count?: number;
  };
  userAPageId?: number | string | null;
  userAPage?: { name?: string; image?: string | null } | null;
  userBId?: string;
  userBPageId?: number | string | null;
  userB?: {
    user_id?: string;
    name?: string;
    image?: string | null;
    isOnline?: boolean;
    online?: boolean;
    lastSeen?: string | number | null;
    last_seen?: string | number | null;
    lastActiveAt?: string | number | null;
    is_verified?: boolean;
    peerHasActiveStory?: boolean;
    peer_has_active_story?: boolean;
    hasActiveStory?: boolean;
    has_active_story?: boolean;
    peerStoryCount?: number;
    peer_story_count?: number;
    unviewedStoryCount?: number;
    unviewed_story_count?: number;
  };
  userBPage?: { name?: string; image?: string | null } | null;
  /** ISO timestamp of the last update — v1 always includes it; v2 groups may omit it. */
  updatedAt?: string | null;
  /** True when this is a group chat (≥ 2 participants other than self). */
  isGroup?: boolean;
  groupName?: string | null;
  groupPhotoUrl?: string | null;
  groupAdminUserIds?: string[];
  createdByUserId?: string | null;
  participants?: Array<{
    user_id?: string;
    name?: string;
    image?: string | null;
    isOnline?: boolean;
    online?: boolean;
    lastSeen?: string | number | null;
    last_seen?: string | number | null;
    lastActiveAt?: string | number | null;
    isAdmin?: boolean;
    peerHasActiveStory?: boolean;
    peer_has_active_story?: boolean;
    hasActiveStory?: boolean;
    has_active_story?: boolean;
    peerStoryCount?: number;
    peer_story_count?: number;
    unviewedStoryCount?: number;
    unviewed_story_count?: number;
  }>;
  /** Backend: include `messageType`, `metadata`, durations, `missed`, `callKind` for call/voice rows. */
  lastMessage?: {
    content?: string;
    createdAt?: string;
    created_at?: string;
    senderId?: string;
    messageType?: string;
    type?: string;
    kind?: string;
    duration?: number;
    durationSeconds?: number;
    talkingTime?: number;
    talkingTimeSeconds?: number;
    callDurationSeconds?: number;
    missed?: boolean;
    callKind?: 'audio' | 'video' | string;
    metadata?: Record<string, unknown>;
  };
  /** Latest message when included from list endpoint (desc order, first = newest) */
  messages?: Array<{
    content?: string;
    createdAt?: string;
    created_at?: string;
    senderId?: string;
    messageType?: string;
    type?: string;
    kind?: string;
    duration?: number;
    durationSeconds?: number;
    talkingTime?: number;
    talkingTimeSeconds?: number;
    callDurationSeconds?: number;
    missed?: boolean;
    callKind?: 'audio' | 'video' | string;
    metadata?: Record<string, unknown>;
  }>;
  unreadCount?: number;
  status?: string;
  requestedById?: string | null;
  /** Set by the server on an incoming request with links, phone numbers or scam words. */
  maybeSpam?: boolean;
  /** Present on v1 1-to-1 chats only — use this to distinguish v1 vs v2 native chats. */
  conversationKey?: string | null;
  /** When true, peer has at least one active story (home strip + Story viewer). */
  peerHasActiveStory?: boolean;
  peer_has_active_story?: boolean;
  hasActiveStory?: boolean;
  has_active_story?: boolean;
  peerStoryCount?: number;
  peer_story_count?: number;
  unviewedStoryCount?: number;
  unviewed_story_count?: number;
  peerUnviewedStoryCount?: number;
  /** Optional: server-driven chat UI — client merges into theme / reactions when present. */
  chatTheme?: {
    wallpaperUrl?: string | null;
    themePresetId?: number;
    reactionEmojiPalette?: string[];
    accentHex?: string | null;
  };
};

export type HopenityChatDirectoryCounts = {
  requested: number;
  blocked: number;
  inbox: number;
  total: number;
};

export type HopenityChatListEnvelope = {
  chats: HopenityChatItem[];
  pagination?: { hasMore: boolean; nextOffset: number };
  counts?: HopenityChatDirectoryCounts;
  /** Present when this envelope was built from an HTTP response (e.g. 401 handling). */
  httpStatus?: number;
  /** The server refused the request because the account is suspended (403). */
  suspended?: boolean;
  /**
   * True when the main request failed or its body was not a chat list, so the
   * envelope says nothing about which chats exist. Callers
   * must not treat a missing row as "removed" — doing so is what made chats
   * vanish from the inbox for one poll whenever a request hiccuped.
   */
  incomplete?: boolean;
  /** True when the legacy v1 merge failed — v1-sourced rows are missing. */
  v1Missing?: boolean;
};

function unwrapChatListPayload(raw: unknown): HopenityChatListEnvelope | HopenityChatItem[] {
  if (raw == null) {
    return { chats: [] };
  }
  if (Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw === 'object' && raw !== null && Array.isArray((raw as HopenityChatListEnvelope).chats)) {
    return raw as HopenityChatListEnvelope;
  }
  return { chats: [] };
}

/**
 * Fetch v1 chat list — returns raw chats array (includes all ACTIVE/REQUESTED v1 chats).
 * Used internally to supplement the v2 chat directory with contacts from older threads.
 *
 * The v1 endpoint returns `responseObject` as either an Array or a plain object
 * with numeric keys (e.g. {0: chat, 1: chat, ...}). Both forms are handled.
 */
async function fetchV1ChatList(token: string): Promise<HopenityChatItem[] | null> {
  try {
    const url = `${API_BASE_URL}${V1_CHAT_LIST_ENDPOINT}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    // null (not []) on failure: an empty list is indistinguishable from "this
    // user has no v1 chats", and the caller would drop every v1 conversation.
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    if (json == null) return null;
    const raw = json?.responseObject ?? json?.data ?? json;

    // The v1 endpoint returns either an array or a numeric-keyed object.
    // Normalise both forms to a plain array.
    let list: HopenityChatItem[] = [];
    if (Array.isArray(raw)) {
      list = raw;
    } else if (raw && typeof raw === 'object') {
      // Could be { chats: [...] } or { 0: chat, 1: chat, ... }
      if (Array.isArray(raw.chats)) {
        list = raw.chats;
      } else {
        // numeric-keyed object — Object.values() produces the array
        const vals = Object.values(raw) as HopenityChatItem[];
        if (vals.length > 0 && typeof vals[0] === 'object' && vals[0] !== null) {
          list = vals;
        }
      }
    }
    return list;
  } catch {
    return null;
  }
}

/**
 * Full chat directory response (includes folder counts when using offset/limit/status).
 *
 * Merges v1 legacy chats into the v2 response for the inbox view so the mobile
 * client sees all accepted contacts — especially for the group-creation contacts
 * picker (NewGroupScreen). v1 chats that already appear in v2 (same peer) are
 * de-duplicated by peerUserId.
 */
export async function fetchHopenityChatDirectory(
  token?: string | null,
  params?: {
    offset?: number;
    limit?: number;
    status?: 'inbox' | 'requested' | 'blocked';
    pageId?: number;
    /** Local user's user_id — lets the v1 merge classify chat sides (page chats, own sent requests). */
    localUserId?: string;
  },
): Promise<HopenityChatListEnvelope> {
  const searchParams = new URLSearchParams();
  if (params?.offset != null) searchParams.set('offset', String(params.offset));
  if (params?.limit != null) searchParams.set('limit', String(params.limit));
  if (params?.status) searchParams.set('status', params.status);
  if (params?.pageId != null) searchParams.set('pageId', String(params.pageId));
  // Page chats are stored in the v1 Chat table, not the v2 ChatThread table.
  // When a pageId filter is requested, always hit the v1 endpoint.
  const endpoint = params?.pageId != null ? V1_CHAT_LIST_ENDPOINT : CHAT_LIST_ENDPOINT;
  const url = `${API_BASE_URL}${endpoint}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method: 'GET',
    headers,
  });

  const httpStatus = response.status;
  const json = await response.json().catch(() => null);
  const raw = json?.responseObject ?? json?.data ?? json;
  const unwrapped = unwrapChatListPayload(raw);

  const bodyIsList =
    Array.isArray(raw) ||
    (raw != null && typeof raw === 'object' && Array.isArray((raw as HopenityChatListEnvelope).chats));
  let base: HopenityChatListEnvelope;
  if (Array.isArray(unwrapped)) {
    base = { chats: unwrapped, httpStatus };
  } else {
    base = { ...unwrapped, httpStatus };
  }
  if (!response.ok || !bodyIsList) {
    base = { ...base, incomplete: true };
  }
  // A suspended Hopenity account is refused everywhere with this 403.
  if (httpStatus === 403 && /suspend/i.test(String(json?.message ?? ''))) {
    base = { ...base, suspended: true };
  }

  // Merge v1 chats when fetching inbox (first page only).
  // Skip merge in page mode — the page inbox must show only that page's conversations,
  // not the personal user's v1 chats.
  const wantInbox = !params?.status || params.status === 'inbox';
  const wantRequested = params?.status === 'requested';
  // v1-native DMs blocked via the v1 endpoint live in the v1 `Chat` table —
  // without this merge, the Blocked People list would only show v2 ChatThread blocks.
  const wantBlocked = params?.status === 'blocked';
  if (token && (wantInbox || wantRequested || wantBlocked) && (params?.offset ?? 0) === 0 && !params?.pageId) {
    try {
      const v1Result = await fetchV1ChatList(token);
      if (v1Result == null) {
        base = { ...base, v1Missing: true };
      }
      const v1Chats = v1Result ?? [];

      // Build a set of IDs already in the response — but only from rows that are
      // themselves v1-sourced (server-merged legacy rows carry `_source: "v1"` /
      // a conversationKey). v1 Chat and v2 ChatThread ids COLLIDE (independent
      // autoincrement sequences), so matching a v1 chat id against v2-native
      // thread ids silently drops unrelated v1 conversations from the inbox.
      const v2ChatIds = new Set<string>(
        base.chats
          .filter(
            c =>
              (c as { _source?: string })._source === 'v1' ||
              (c as { conversationKey?: unknown }).conversationKey != null,
          )
          .map(c => String(c.id ?? '')),
      );
      const v2PeerIds = new Set<string>(
        base.chats.flatMap(c => {
          if (c.participants?.length || c.booking) return [];
          const ids: string[] = [];
          if (c.userAId) ids.push(c.userAId);
          if (c.userBId) ids.push(c.userBId);
          return ids;
        }),
      );

      // Build a lookup map so we can enrich v2 chats that are missing `updatedAt`
      // (the v2 API omits `updatedAt` on group chats, while the v1 endpoint includes
      // it for the same rows — we use v1 data to fill the gap before sorting).
      const v1ById = new Map<string, HopenityChatItem>(
        v1Chats.map(c => [String(c.id ?? ''), c]),
      );

      // Enrich v2 chats that lack `updatedAt` with the v1 value so the sort below
      // can use a real timestamp instead of falling back to 0.
      const enrichedBase = base.chats.map(c => {
        const v1 = v1ById.get(String(c.id ?? ''));
        if (!v1) return c;
        const patch: Record<string, unknown> = {};
        // lastMessageAt is what the sort keys on, so fill it first.
        if ((c as any).lastMessageAt == null && (v1 as any).lastMessageAt != null) {
          patch.lastMessageAt = (v1 as any).lastMessageAt;
        }
        if ((c as any).updatedAt == null) {
          const v1Updated = (v1 as any).updatedAt ?? (v1 as any).updated_at;
          if (v1Updated) patch.updatedAt = v1Updated;
        }
        return Object.keys(patch).length > 0 ? { ...c, ...patch } : c;
      });

      const localUid = params?.localUserId ? String(params.localUserId) : null;
      const v1Only = v1Chats.filter(c => {
        // A request the local user themselves sent belongs in their inbox
        // (Messenger-style) — only requests RECEIVED from others go to Requests.
        const isOwnSentRequest =
          c.status === 'REQUESTED' &&
          localUid != null &&
          c.requestedById != null &&
          String(c.requestedById) === localUid;
        const matchesStatus = wantRequested
          ? c.status === 'REQUESTED' && !isOwnSentRequest
          : wantBlocked
          ? c.status === 'BLOCKED'
          : c.status === 'ACTIVE' || isOwnSentRequest;
        if (!matchesStatus) return false;
        // Personal inbox must not surface chats where the local user participates
        // AS one of their pages — those belong in that page's inbox only.
        if (localUid != null && !wantRequested && !wantBlocked) {
          const localIsPageSide =
            (String(c.userAId ?? '') === localUid && c.userAProfileType === 'PAGE') ||
            (String(c.userBId ?? '') === localUid && c.userBProfileType === 'PAGE');
          if (localIsPageSide) return false;
        }
        // Always deduplicate by chat ID
        if (v2ChatIds.has(String(c.id ?? ''))) return false;
        const peerA = c.userAId;
        const peerB = c.userBId;
        if (!peerA || !peerB) return false;
        // The chat of a booking stands next to the ordinary chat with the same person.
        if (c.booking) return true;
        // For REQUESTED/BLOCKED modes: skip peer-ID dedup — v2PeerIds includes the local
        // user's ID (they appear in every v2 chat), which would incorrectly filter
        // out all v1 chats. ID-based dedup above is sufficient since v1/v2 use
        // different ID spaces.
        if (wantRequested || wantBlocked) return true;
        // A conversation with a PAGE is distinct from a personal chat with the
        // page's owner — never peer-dedupe it away.
        if (c.userAProfileType === 'PAGE' || c.userBProfileType === 'PAGE') return true;
        return !v2PeerIds.has(peerA) && !v2PeerIds.has(peerB);
      });

      // Always sort — previously this only ran when v1Only was non-empty, which
      // meant the v2 list order (groups first, regardless of timestamp) was used
      // whenever every v1 chat already appeared in v2 by ID. Now we sort every time.
      const merged = v1Only.length > 0
        ? [...enrichedBase, ...v1Only]
        : enrichedBase;

      // Sort by REAL activity, in the same priority the server uses.
      //
      // This used to read `updatedAt` first — which is the server's @updatedAt
      // column, bumped by any write to the row (a status heal, a block toggle, a
      // bulk migration). So a chat whose last message was weeks ago floated to
      // the top, and this client-side sort silently overrode the server's
      // correct ordering after it was fixed. `lastMessageAt` is the authoritative
      // last-activity timestamp; updatedAt stays only as a last resort for rows
      // that have neither (e.g. a group with no messages yet).
      const activityAt = (row: any): number => {
        const raw =
          row?.lastMessageAt ??
          row?.last_message_at ??
          row?.lastMessage?.createdAt ??
          row?.updatedAt ??
          row?.updated_at ??
          0;
        const ms = new Date(raw).getTime();
        return Number.isFinite(ms) ? ms : 0;
      };
      merged.sort((a, b) => activityAt(b) - activityAt(a));
      base = { ...base, chats: merged };
    } catch {
      // v1 merge is best-effort — never block the main response, but say the
      // result is partial so the inbox keeps the v1 rows it already has.
      base = { ...base, v1Missing: true };
    }
  }

  return base;
}

/**
 * Lightweight check that the bearer token is accepted by the same API used for chats.
 * Call from the login screen **before** promoting Redux session to avoid Home → 401 → logout flash.
 */
export async function validateHopeChatAccessToken(
  token: string,
): Promise<'valid' | 'unauthorized' | 'unavailable'> {
  const trimmed = typeof token === 'string' ? token.trim() : '';
  if (!trimmed) return 'unauthorized';
  try {
    const dir = await fetchHopenityChatDirectory(trimmed, {
      limit: 1,
      offset: 0,
      status: 'inbox',
    });
    const st = dir.httpStatus ?? 200;
    // Another 403 is a firewall or a hiccup, not a login that ended.
    if (st === 401 || dir.suspended) return 'unauthorized';
    if (st >= 400) return 'unavailable';
    return 'valid';
  } catch {
    return 'unavailable';
  }
}

export async function fetchHopenityChatList(
  token?: string | null,
  params?: { offset?: number; limit?: number; status?: string },
): Promise<HopenityChatItem[]> {
  const dir = await fetchHopenityChatDirectory(token, {
    offset: params?.offset,
    limit: params?.limit,
    status: params?.status as 'inbox' | 'requested' | 'blocked' | undefined,
  });
  return dir.chats;
}

export type HopenityChatMessage = {
  id?: number | string;
  content?: string;
  createdAt?: string;
  created_at?: string;
  senderId?: string;
  sender?: { user_id?: string; name?: string; image?: string | null };
  read?: boolean;
  viewerRead?: boolean;
  recipientRead?: boolean;
  readAt?: string;
  deliveredAt?: string;
  delivered?: boolean;
  /** sent | delivered | read — align with your receipts API */
  deliveryStatus?: string;
  status?: string;
  messageType?: string;
  type?: string;
  kind?: string;
  /** Typed-kind payload (plaintext, small) and the text to show when a kind has no renderer. */
  meta?: Record<string, unknown> | null;
  fallbackText?: string | null;
  duration?: number;
  durationSeconds?: number;
  talkingTime?: number;
  talkingTimeSeconds?: number;
  callDurationSeconds?: number;
  missed?: boolean;
  callKind?: 'audio' | 'video' | string;
  metadata?: Record<string, unknown>;
  deletedAt?: string | null;
  replyTo?: {
    id?: number | string;
    content?: string;
    senderId?: string;
    sender?: { user_id?: string; name?: string; image?: string | null };
  } | null;
};

export type HopenityChatMessagesPage = {
  messages: HopenityChatMessage[];
  pagination: {
    hasMore: boolean;
    nextBefore: number | null;
  } | null;
};

function unwrapChatMessagesEnvelope(json: unknown): HopenityChatMessagesPage {
  if (!json || typeof json !== 'object') return { messages: [], pagination: null };
  const body = json as { responseObject?: unknown; data?: unknown };
  const envelope = body.responseObject ?? body.data;
  const payload = envelope ?? json;

  if (Array.isArray(payload)) {
    return { messages: payload as HopenityChatMessage[], pagination: null };
  }

  if (
    payload &&
    typeof payload === 'object' &&
    'messages' in payload &&
    Array.isArray((payload as HopenityChatMessagesPage).messages)
  ) {
    const p = payload as HopenityChatMessagesPage;
    return {
      messages: p.messages,
      pagination: p.pagination ?? null,
    };
  }

  return { messages: [], pagination: null };
}

export type PeerChatRequest = {
  /** The real conversation id, or null when the server refused or could not be reached. */
  id: string | null;
  isV1Chat?: boolean;
  /** Why the server refused, in words for the person. */
  message?: string;
  /** `BLOCKED_BY_YOU`: this person has to unblock first. */
  reason?: string;
};

/** POST /api/v1/chats — get or create a 1-to-1 conversation with targetUserId. */
export async function requestPeerChat(
  targetUserId: string,
  token: string,
  senderPageId?: string | null,
  targetPageId?: string | null,
): Promise<PeerChatRequest> {
  try {
    const body: Record<string, unknown> = { targetUserId };
    if (senderPageId) body.senderPageId = senderPageId;
    // Messaging a page: targetUserId is the page owner, targetPageId marks the
    // page as the real participant so the chat lands in the page's inbox.
    if (targetPageId) body.targetPageId = targetPageId;
    const response = await fetch(`${API_BASE_URL}/api/v1/chats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => null);
    const raw = json?.responseObject ?? json?.data ?? json;
    if (!response.ok) {
      // Only a deliberate refusal carries words meant for the person.
      const refused = response.status === 403 || response.status === 404 || response.status === 429;
      return { id: null, message: refused ? json?.message : undefined, reason: json?.responseObject?.reason };
    }
    const id = raw?.id ?? raw?.chatId ?? raw?.conversation_id;
    return { id: id != null ? String(id) : null, isV1Chat: !!raw?.conversationKey };
  } catch {
    return { id: null };
  }
}

/** Lift your block on a person, wherever it was set. */
export async function unblockPerson(userId: string, token: string): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/users/unblock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ blockedId: userId }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export type PeerChatVersion = {
  chatId: string;
  /** Mirrors ChatsContext's `isV1Chat: !!chat.conversationKey` — callers need
   * this to pick v1 vs v2 message endpoints; guessing wrong writes the message
   * to a version InboxContext never reads back from that thread. */
  isV1Chat: boolean;
};

/**
 * Same as requestPeerChat but also reports which message-API generation
 * this chat is, so a caller outside InboxContext (e.g. a story reply) can
 * send the message through the endpoint that will actually be read back.
 */
export async function getOrCreatePeerChatWithVersion(
  targetUserId: string,
  token: string,
): Promise<PeerChatVersion | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/chats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ targetUserId }),
    });
    const json = await response.json().catch(() => null);
    const raw = json?.responseObject ?? json?.data ?? json;
    const id = raw?.id ?? raw?.chatId ?? raw?.conversation_id;
    if (id == null) return null;
    return { chatId: String(id), isV1Chat: !!raw?.conversationKey };
  } catch {
    return null;
  }
}

export type PeerChatInfo = {
  chatId: string;
  peerName: string;
  peerAvatarUrl: string | null;
};

/**
 * Same as requestPeerChat but also returns the peer's display name and
 * avatar extracted from the response, so callers can pass them to navigation
 * params without a separate profile lookup.
 */
export async function getOrCreatePeerChatWithInfo(
  targetUserId: string,
  token: string,
): Promise<PeerChatInfo | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/chats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ targetUserId }),
    });
    const json = await response.json().catch(() => null);
    const raw = json?.responseObject ?? json?.data ?? json;
    const id = raw?.id ?? raw?.chatId ?? raw?.conversation_id;
    if (id == null) return null;
    // The API response embeds userA / userB; pick whichever matches targetUserId.
    const userA = raw?.userA;
    const userB = raw?.userB;
    const targetIdStr = String(targetUserId);
    const peer = String(userA?.user_id ?? '') === targetIdStr ? userA
               : String(userB?.user_id ?? '') === targetIdStr ? userB
               : null;
    return {
      chatId: String(id),
      peerName: peer?.name ?? '',
      peerAvatarUrl: peer?.image ?? null,
    };
  } catch {
    return null;
  }
}

/** Loads messages; unwraps `{ messages, pagination }` from `responseObject`. */
export async function fetchHopenityChatMessages(
  chatId: string | number,
  token?: string | null,
  params?: { limit?: number; before?: number | string; isGroup?: boolean; throwOnError?: boolean },
): Promise<HopenityChatMessagesPage> {
  const searchParams = new URLSearchParams();
  if (params?.limit != null) searchParams.set('limit', String(params.limit));
  if (params?.before != null) searchParams.set('before', String(params.before));
  const query = searchParams.toString();
  // Group chats are created via v2/groups and have v2 IDs — v1 returns 403 for them.
  const apiVersion = params?.isGroup ? 'v2' : 'v1';
  const url = `${API_BASE_URL}/api/${apiVersion}/chats/${chatId}/messages${query ? `?${query}` : ''}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-HopeChat-Kinds': '1',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method: 'GET',
    headers,
  });

  if (params?.throwOnError && response.ok === false) throw new Error(`messages ${response.status}`);

  const json = await response.json().catch(() => null);
  return unwrapChatMessagesEnvelope(json);
}

export type DeleteScope = 'me' | 'everyone';

/**
 * Delete a message. `everyone` tombstones it for all participants (sender only,
 * time-limited by the server); `me` hides it from this user's view only.
 * v2 threads (groups + v2 DMs) use the v2 endpoint; legacy v1 chats hard-delete.
 */
export async function deleteHopenityChatMessage(
  messageId: string | number,
  token?: string | null,
  opts: { scope?: DeleteScope; v2?: boolean } = {},
): Promise<{ ok: boolean; error?: string }> {
  if (!token) return { ok: false, error: 'Not authenticated' };
  const scope = opts.scope ?? 'everyone';
  const version = opts.v2 ? 'v2' : 'v1';
  const qs = `?scope=${scope}`;
  const url = `${API_BASE_URL}/api/${version}/chats/messages/${encodeURIComponent(String(messageId))}${qs}`;
  try {
    const response = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await response.json().catch(() => null);
    if (response.ok) return { ok: true };
    return { ok: false, error: json?.message ?? 'Delete failed' };
  } catch {
    return { ok: false, error: 'Network error' };
  }
}

/**
 * Delete (hide) a conversation for THIS user. v2 also stamps a clear cutoff so
 * history does not come back when a new message revives the thread.
 */
export async function deleteConversationForMe(
  chatId: string | number,
  token?: string | null,
  v2 = true,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/${v2 ? 'v2' : 'v1'}/chats/${encodeURIComponent(String(chatId))}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
    );
    // A deleted chat must not keep matching in search.
    if (res.ok) removeChatIndex(String(chatId));
    return res.ok;
  } catch {
    return false;
  }
}

/** Clear this user's view of a conversation (the peer keeps theirs). */
export async function clearHopenityChat(
  chatId: string | number,
  token?: string | null,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/chats/${encodeURIComponent(String(chatId))}/clear`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Edit the text of a message the current user sent.
 * v1/v2 message ids share one id space, so try the generation the chat belongs
 * to first and fall back to the other (mirrors the Hopenity client).
 */
export async function editHopenityChatMessage(
  messageId: string | number,
  content: string,
  token?: string | null,
  preferV2?: boolean,
): Promise<{ ok: boolean; editedAt?: string; error?: string }> {
  if (!token) return { ok: false, error: 'Not authenticated' };
  const id = encodeURIComponent(String(messageId));
  const order: Array<'v1' | 'v2'> = preferV2 ? ['v2', 'v1'] : ['v1', 'v2'];
  let lastError: string | undefined;
  for (const version of order) {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/${version}/chats/messages/${id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ content }),
        },
      );
      const json = await response.json().catch(() => null);
      if (response.ok) {
        const raw = json?.responseObject ?? json?.data ?? json;
        const editedAt = raw?.editedAt ?? raw?.edited_at;
        return { ok: true, editedAt: editedAt ? String(editedAt) : undefined };
      }
      lastError = json?.message ?? lastError;
    } catch {
      lastError = lastError ?? 'Network error';
    }
  }
  return { ok: false, error: lastError ?? 'Edit failed' };
}

/**
 * Dedicated lean endpoint for message requests.
 * Returns { chats, total } with 2 backend queries only (no unread subquery per row).
 */
export async function fetchChatRequests(
  token?: string | null,
  pageId?: number,
  offset?: number,
  limit?: number,
): Promise<{
  chats: HopenityChatItem[];
  total: number;
  httpStatus: number;
  hasMore: boolean;
  nextOffset: number;
}> {
  if (!token) return { chats: [], total: 0, httpStatus: 401, hasMore: false, nextOffset: 0 };
  const params = new URLSearchParams();
  if (pageId != null) params.set('pageId', String(pageId));
  if (offset != null) params.set('offset', String(offset));
  if (limit != null) params.set('limit', String(limit));
  const url = `${API_BASE_URL}/api/v1/chats/requests${params.toString() ? `?${params.toString()}` : ''}`;
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    const httpStatus = response.status;
    const json = await response.json().catch(() => null);
    const payload = json?.responseObject ?? json?.data ?? json;
    const chats: HopenityChatItem[] = Array.isArray(payload?.chats) ? payload.chats : [];
    const total: number = typeof payload?.total === 'number' ? payload.total : chats.length;
    // Server used to hard-cap at 100 with no pagination — accounts with more than 100
    // pending requests silently lost everything past #100. It now paginates via
    // offset/limit; surface that here so the screen can page through the rest.
    const hasMore: boolean =
      typeof payload?.pagination?.hasMore === 'boolean'
        ? payload.pagination.hasMore
        : (offset ?? 0) + chats.length < total;
    const nextOffset: number =
      typeof payload?.pagination?.nextOffset === 'number'
        ? payload.pagination.nextOffset
        : (offset ?? 0) + chats.length;
    // Safety net for older servers: opening a chat is not a request. Paging offsets stay unfiltered.
    return { chats: chats.filter(c => !isEmptyRequest(c as Parameters<typeof isEmptyRequest>[0])), total, httpStatus, hasMore, nextOffset };
  } catch {
    return { chats: [], total: 0, httpStatus: 0, hasMore: false, nextOffset: offset ?? 0 };
  }
}

/**
 * Mark inbound messages read (server PATCH).
 * Groups → v2 groups endpoint. 1:1 → route by the chat's generation (`useV2Dm`
 * for v2-native DMs): v1/v2 ids collide, so sending a v2-native DM's id to the
 * v1 endpoint can mark an unrelated v1 chat read and leave the real thread unread.
 */
export async function markHopenityChatRead(
  chatId: string | number,
  token?: string | null,
  isGroup?: boolean,
  useV2Dm?: boolean,
): Promise<boolean> {
  if (!token) return false;
  const id = encodeURIComponent(String(chatId));
  const url = isGroup
    ? `${API_BASE_URL}/api/v2/groups/${id}/read`
    : useV2Dm
    ? `${API_BASE_URL}/api/v2/chats/${id}/read`
    : `${API_BASE_URL}/api/v1/chats/${id}/read`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  });
  return response.ok;
}

/**
 * Accept an incoming chat request.
 *
 * v1 Chat and v2 ChatThread ids collide (shared numeric id space), so blind
 * "v1 first, v2 on 404" routing can hit an unrelated v1 chat: it answers 403
 * (not yours) or — worst case — 200 "already accepted" without touching the real
 * request, which then sits in the Requests folder forever. Callers that know the
 * row's origin (v1 rows carry a conversationKey / `_source: "v1"`) must pass
 * `preferV2` so the right endpoint is tried first. The server cross-delegates, so
 * the other generation is tried only on 404: after a real refusal it could accept
 * an unrelated request that shares the id.
 *
 * Returns { ok, message, gone }; `gone` means the request can no longer be answered.
 */
export async function acceptHopenityChatRequest(
  chatId: string | number,
  token?: string | null,
  opts?: { preferV2?: boolean },
): Promise<{ ok: boolean; message: string | null; gone?: boolean }> {
  if (!token) return { ok: false, message: 'Not signed in.' };

  const cid = encodeURIComponent(String(chatId));
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const attempt = async (
    version: 'v1' | 'v2',
  ): Promise<{ ok: boolean; message: string | null; status?: number }> => {
    try {
      const r = await fetch(
        `${API_BASE_URL}/api/${version}/chats/${cid}/request/accept`,
        { method: 'PATCH', headers },
      );
      if (r.ok) return { ok: true, message: null };
      const j = await r.json().catch(() => null);
      return { ok: false, message: (j?.message ?? j?.error ?? null) as string | null, status: r.status };
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : 'Network error.' };
    }
  };

  const order: Array<'v1' | 'v2'> = opts?.preferV2 ? ['v2', 'v1'] : ['v1', 'v2'];
  const first = await attempt(order[0]);
  if (first.ok) return { ok: true, message: null };
  const result = first.status === 404 ? await attempt(order[1]) : first;
  if (result.ok) return { ok: true, message: null };
  return { ok: false, message: first.message ?? result.message, gone: result.status === 403 || result.status === 404 };
}

/**
 * A send the server refused on purpose (403 message request not accepted yet,
 * 429 too fast, blocked...). Kept apart from network failures so the chat can
 * say WHY instead of a bare "Not sent" that looks like an outage.
 */
export type SendRefusal = { status: number; message: string; /** Failure `responseObject`: `code`, `mutedUntil`, `retryAfterSeconds`. */ body?: unknown };
export type SendResult = { message: HopenityChatMessage | null; refusal?: SendRefusal };

export async function sendHopenityChatMessageResult(
  chatId: string | number,
  content: string,
  token?: string | null,
  senderPageId?: string | null,
  isGroup?: boolean,
  replyToId?: string | number | null,
  /** Attaches this message to a story as a reply — same `storyId` field the web app sends. */
  storyId?: string | number | null,
  /** Stable per-message id so a retry can never create a duplicate server-side. */
  clientMessageId?: string | number | null,
  /** `stays`: not even a timer deletes this one (the timer message itself, which new phones must still find). */
  opts?: { stays?: boolean },
): Promise<SendResult> {
  if (!content || !token) return { message: null };

  // Group chats are v2 entities — v1 returns 403 for them.
  const apiVersion = isGroup ? 'v2' : 'v1';
  const url = `${API_BASE_URL}/api/${apiVersion}/chats/${chatId}/messages`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    'X-HopeChat-Kinds': '1',
  };
  const body: Record<string, unknown> = { content };
  if (senderPageId) body.senderPageId = senderPageId;
  if (replyToId != null) body.replyToId = replyToId;
  if (clientMessageId != null) body.clientMessageId = String(clientMessageId);
  // Older chats have no timer on the server, so each message says itself when it is to be deleted there.
  const chatTimer = isGroup || opts?.stays ? null : readOwnTimer(timerKey(chatId, false));
  if (chatTimer && chatTimer.seconds > 0) body.disappearAfterSeconds = chatTimer.seconds;
  // Backend validates storyId as a number ("Expected number, received
  // string") — StorySlide.id is a string, so passing it through unconverted
  // made every story-reply send fail with a 400 the caller never surfaced,
  // silently dropping the message while the composer cleared as if it sent.
  if (storyId != null) {
    const n = typeof storyId === 'number' ? storyId : Number(storyId);
    if (Number.isFinite(n)) body.storyId = n;
  }

  // v2 threads: send over the already-open socket (no new HTTP round trip).
  // Same server code path as the POST below. Only an unreachable socket or a
  // missing ack falls through to HTTP; a definitive refusal (403/429…) does not.
  if (isGroup) {
    const ack = await callSocket.sendChatMessage(chatId, body);
    if (ack) {
      if (ack.success) {
        const raw = (ack.responseObject ?? ack.data) as unknown;
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { message: raw as HopenityChatMessage };
      } else if (Number(ack.statusCode) >= 400 && Number(ack.statusCode) < 500) {
        return { message: null, refusal: { status: Number(ack.statusCode), message: String(ack.message ?? ''), body: ack.responseObject ?? ack.data } };
      }
    }
  }

  // Without a deadline a stalled connection left the bubble "sending" for
  // minutes and then appearing late. Fail fast so the user can retry.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const json = await response.json().catch(() => null);
    if (!response.ok) {
      return response.status >= 400 && response.status < 500
        ? { message: null, refusal: { status: response.status, message: String(json?.message ?? ''), body: json?.responseObject } }
        : { message: null };
    }
    const raw = json?.responseObject ?? json?.data ?? json;
    return { message: raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as HopenityChatMessage) : null };
  } finally {
    clearTimeout(timer);
  }
}

/** Same as sendHopenityChatMessageResult, for callers that only need the message (null on any failure). */
export async function sendHopenityChatMessage(
  ...args: Parameters<typeof sendHopenityChatMessageResult>
): Promise<HopenityChatMessage | null> {
  return (await sendHopenityChatMessageResult(...args)).message;
}

/**
 * The server cross-checks the declared MIME against the file EXTENSION and
 * rejects the upload when they disagree, so the MIME must follow the actual
 * file rather than the broad media category.
 *
 * Sending every video as `video/mp4` was exactly that disagreement: `video/mp4`
 * is only valid for `.mp4`/`.m4v`, so a `.mov` from the iOS camera roll — or a
 * `.3gp`/`.mkv`/`.webm` from an Android gallery — was refused with 415 and the
 * bubble just failed. Same class of bug as the voice `audio/mpeg` one already
 * fixed below; this generalises the fix instead of hardcoding one more default.
 */
const EXTENSION_MIME_TYPES: Record<string, string> = {
  // Video — pairs mirror MIME_ALLOWED_EXTENSIONS in the backend's uploadMiddleware.
  '.mp4': 'video/mp4',
  '.m4v': 'video/x-m4v',
  '.mov': 'video/quicktime',
  '.qt': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.3gp': 'video/3gpp',
  '.3g2': 'video/3gpp2',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.wmv': 'video/x-ms-wmv',
  '.ts': 'video/mp2t',
  '.ogv': 'video/ogg',
  '.flv': 'video/x-flv',
  // Image
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.avif': 'image/avif',
  // Audio
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wav': 'audio/wav',
  '.amr': 'audio/amr',
  '.caf': 'audio/x-caf',
  '.flac': 'audio/flac',
};

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return '';
  // Strip any query string a content:// or https:// URI may carry.
  return fileName.slice(dot).split(/[?#]/)[0]!.toLowerCase();
}

function getUploadMimeType(
  mediaType: 'image' | 'video' | 'voice',
  fileName?: string,
): string {
  // Prefer the extension the file actually has — that is what the server
  // validates against.
  const byExtension = fileName ? EXTENSION_MIME_TYPES[extensionOf(fileName)] : undefined;
  if (byExtension) return byExtension;

  switch (mediaType) {
    case 'image':
      return 'image/jpeg';
    case 'video':
      return 'video/mp4';
    case 'voice':
      // Recorders here produce AAC in an MP4 container (.m4a), not MP3. Claiming
      // audio/mpeg made the server's MIME/extension check disagree with itself.
      return 'audio/mp4';
    default:
      return 'application/octet-stream';
  }
}

function getUploadFileName(uri: string, mediaType: 'image' | 'video' | 'voice'): string {
  const parts = uri.split('/');
  const candidate = (parts.pop() ?? '').split(/[?#]/)[0]!;
  // Only keep the original name when its extension is one the server actually
  // recognises. An unknown extension (or a bare `content://` id that merely
  // happens to contain a dot) would be rejected on the filename alone, so fall
  // through to a safe default rather than sending something we know fails.
  if (candidate.includes('.') && EXTENSION_MIME_TYPES[extensionOf(candidate)]) {
    return candidate;
  }
  if (mediaType === 'image') return `upload-${Date.now()}.jpg`;
  if (mediaType === 'video') return `upload-${Date.now()}.mp4`;
  // ".dat" matched no allowed extension, so a recording whose URI had no
  // extension was rejected on filename alone.
  if (mediaType === 'voice') return `upload-${Date.now()}.m4a`;
  return `upload-${Date.now()}.dat`;
}

/**
 * Toggle a reaction. Same emoji twice removes it, a different emoji replaces —
 * the server enforces one reaction per person per message.
 *
 * Reactions were previously local-only state with a TODO where this call
 * belonged, so they vanished on reload and nobody ever saw anyone else's.
 */
export async function reactToMessage(
  messageId: string | number,
  emoji: string,
  token: string,
  v2 = false,
): Promise<boolean> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/${v2 ? 'v2' : 'v1'}/chats/messages/${encodeURIComponent(String(messageId))}/react`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ emoji }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export type RemoteReaction = {
  emoji: string;
  userId: string;
  userName: string;
  avatar?: string | null;
};

export async function fetchMessageReactions(
  chatId: string | number,
  messageId: string | number,
  token: string,
): Promise<RemoteReaction[]> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/chats/${encodeURIComponent(String(chatId))}/messages/${encodeURIComponent(String(messageId))}/reactions`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) return [];
    const json = await res.json().catch(() => null);
    const rows: unknown = json?.responseObject ?? [];
    if (!Array.isArray(rows)) return [];

    return rows.map(r => {
      const row = r as Record<string, unknown>;
      const u = (row.user ?? {}) as Record<string, unknown>;
      return {
        emoji: String(row.emoji ?? ''),
        userId: String(u.user_id ?? row.userId ?? ''),
        userName: String(u.name ?? '') || 'Unknown',
        avatar: typeof u.image === 'string' ? u.image : null,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Upload a chat file, end-to-end encrypted when the chat can take it, and return the link to send. `sealed` tells the
 * caller that the message must then go out end-to-end encrypted too (isEndToEndWire).
 */
export async function uploadForChat(
  chat: Parameters<typeof chatSupportsEncryptedMedia>[0],
  localUri: string,
  mediaType: 'image' | 'video' | 'voice' | 'file',
  opts: Parameters<typeof uploadChatMedia>[3] = {},
): Promise<{ url: string; sealed: boolean } | null> {
  if (!(await chatSupportsEncryptedMedia(chat))) {
    const url = await uploadChatMedia(localUri, mediaType, chat.token, opts);
    return url ? { url, sealed: false } : null;
  }
  const name = opts.fileName ?? getUploadFileName(localUri, mediaType === 'file' ? 'image' : mediaType);
  const { uri, ext } = mediaType === 'image' ? await preparePhoto(localUri, extensionOf(name)) : { uri: localUri, ext: extensionOf(name) };
  const file = await sealFile(uri, ext.replace(/^\./, '').toLowerCase());
  const url = await uploadChatMedia(`file://${file.path}`, mediaType, chat.token, {
    ...opts, fileName: 'file.hcf', mimeType: 'application/octet-stream',
  }).catch(() => null);
  if (!url) {
    await file.discard();
    return null;
  }
  return { url: await file.finish(url), sealed: true };
}

/** The server used to turn HEIC into JPEG and shrink very large photos; for an encrypted one the phone does. */
async function preparePhoto(uri: string, extension: string): Promise<{ uri: string; ext: string }> {
  const ext = extension.replace(/^\./, '').toLowerCase();
  if (ext === 'gif') return { uri, ext };
  const size = await RNFS.stat(uri.replace(/^file:\/\//, '')).then(s => Number(s.size), () => 0);
  if (!/^hei[cf]$/.test(ext) && size > 0 && size < 2_000_000) return { uri, ext };
  const out = await ImageCompressor.compress(uri, { compressionMethod: 'manual', maxWidth: 2560, maxHeight: 2560, quality: 0.85, output: 'jpg' });
  return { uri: out, ext: 'jpg' };
}

export async function uploadChatMedia(
  localUri: string,
  mediaType: 'image' | 'video' | 'voice' | 'file',
  token?: string | null,
  opts: {
    onProgress?: (fraction: number) => void;
    signal?: AbortSignal;
    fileName?: string;
    mimeType?: string;
    /** The server refused: its `reason` code (e.g. MALWARE_DETECTED, SCAN_UNAVAILABLE) and message. */
    onRefused?: (refusal: { status: number; reason?: string; message?: string }) => void;
    /**
     * Chat media (default): the server stores a video as sent, never compressed or
     * re-encoded; it only removes the GPS and other metadata. False lets it compress.
     */
    asSent?: boolean;
  } = {},
): Promise<string | null> {
  if (!localUri || !token || opts.signal?.aborted) return null;

  const url = `${API_BASE_URL}/api/v1/upload`;
  const fileName = opts.fileName ?? getUploadFileName(localUri, mediaType === 'file' ? 'image' : mediaType);
  // Derived from the RESOLVED filename, so the pair the server receives is
  // always self-consistent.
  const mimeType = opts.mimeType ?? getUploadMimeType(mediaType === 'file' ? 'image' : mediaType, fileName);

  const formData = new FormData();
  formData.append('file', {
    uri: localUri,
    type: mimeType,
    name: fileName,
  } as any);
  if (opts.asSent !== false) formData.append('purpose', 'chat');

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  // Without a timeout an upload that stalls (dead spot, captive portal, server
  // wedged mid-request) never settles, so the bubble spins forever with no way
  // to retry. Video gets a longer budget than a photo because it is legitimately
  // bigger, not because it is expected to be slow.
  // A 100 MB document on a slow mobile uplink takes many minutes; it has a cancel button.
  const timeoutMs = mediaType === 'file' ? 30 * 60_000 : mediaType === 'video' ? 180_000 : 60_000;
  // XHR rather than fetch: fetch cannot report upload progress in React Native.
  const response = await new Promise<{ status: number; body: string } | null>(resolve => {
    const xhr = new XMLHttpRequest();
    const onAbort = () => xhr.abort();
    const done = (value: { status: number; body: string } | null, why?: string) => {
      opts.signal?.removeEventListener('abort', onAbort);
      if (why) console.warn(`[upload] ${mediaType} ${why}`);
      resolve(value);
    };
    xhr.open('POST', url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.timeout = timeoutMs;
    xhr.onload = () => done({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => done(null, 'network error');
    xhr.ontimeout = () => done(null, `timed out after ${timeoutMs}ms`);
    xhr.onabort = () => done(null);
    if (xhr.upload && opts.onProgress) {
      xhr.upload.onprogress = e => {
        if (e.lengthComputable && e.total > 0) opts.onProgress!(e.loaded / e.total);
      };
    }
    opts.signal?.addEventListener('abort', onAbort);
    xhr.send(formData);
  });
  if (!response) return null;

  let json: any = null;
  try {
    json = JSON.parse(response.body);
  } catch {}

  // Every failure used to collapse into `null`, indistinguishable from success —
  // so a rejected upload (415 wrong type, 413 too large, 401 stale token) looked
  // to the user like the message simply never sent, with nothing logged anywhere.
  if (response.status < 200 || response.status >= 300) {
    console.warn(
      `[upload] ${mediaType} failed HTTP ${response.status}:`,
      String(json?.message ?? '').slice(0, 200),
    );
    opts.onRefused?.({
      status: response.status,
      reason: typeof json?.reason === 'string' ? json.reason : undefined,
      message: typeof json?.message === 'string' ? json.message : undefined,
    });
    return null;
  }

  const raw = json?.responseObject ?? json?.data ?? json;
  const urlValue = raw?.url ?? raw?.responseObject?.url ?? raw?.data?.url;
  if (typeof urlValue !== 'string') {
    console.warn(`[upload] ${mediaType} succeeded but returned no url`, json);
    return null;
  }
  return urlValue;
}

export async function blockHopeChatUser(
  chatId: string | number,
  token?: string | null,
  useV2?: boolean,
): Promise<boolean> {
  if (!token) return false;
  // Groups and v2-native DMs (no conversationKey) are enforced via ChatThread —
  // blocking through v1 would set status on an unrelated/missing v1 Chat row.
  const apiVersion = useV2 ? 'v2' : 'v1';
  const url = `${API_BASE_URL}/api/${apiVersion}/chats/${encodeURIComponent(String(chatId))}/block`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  return response.ok;
}

export async function unblockHopeChatUser(
  chatId: string | number,
  token?: string | null,
  useV2?: boolean,
): Promise<boolean> {
  if (!token) return false;
  const apiVersion = useV2 ? 'v2' : 'v1';
  const url = `${API_BASE_URL}/api/${apiVersion}/chats/${encodeURIComponent(String(chatId))}/unblock`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  return response.ok;
}

export function formatChatTime(timestamp?: string): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) {
    return formatClock12h(date);
  }

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

import { shouldShowIncomingTyping } from '../services/typingGate';
import { REQUEST_CHANGED_EVENT, isV2Message } from '../services/messageRequests';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import { HISTORY_RESTORED_EVENT } from '../services/e2ee/archive';
import { Dialog } from '../components/AppDialog';

import { CHAT_READ_LOCALLY_EVENT, isChatOpen } from '../services/openChat';

/** Emitting this event from anywhere (e.g. FCM handler) triggers an immediate inbox reload. */
import { disappearingPreview, timerKey } from '../services/disappearing';
import { getTypingIndicator, legacyDisappearingTimer } from '../services/chatPrefs';
export const RELOAD_CHAT_LIST_EVENT = 'hopechat:reload_chat_list';
const POLL_INTERVAL_MS = 30_000;
/**
 * How long a friend keeps showing "active" after the last time we actually
 * saw them online, from ANY source (live socket push or a REST snapshot).
 * Both the presence-socket handler and the 30s REST poll below read/write the
 * same `lastOnlineAtRef` map so neither one can undercut the other — without
 * this, a REST poll's slightly-stale snapshot would flip someone back to
 * "offline" the instant it landed, even while the live socket said they were
 * still online seconds earlier, which is what made two people who were both
 * genuinely in the app see each other pop in and out of the active strip.
 */
// 5 minutes: someone who closes the app for a moment stays in the active strip
// instead of popping out and back in (people read that as the app glitching).
const PRESENCE_GRACE_MS = 5 * 60_000;
import { useAppSelector } from '../hooks/redux';
import { store } from '../redux/store';
import { endSession, sessionRefused } from '../services/sessionEnded';
import {
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import {
  fetchHopenityChatDirectory,
  formatChatTime,
  HopenityChatItem,
} from '../services/chatService';
import { callSocket } from '../services/callSocket';
import { formatChatListPreview } from '../services/chatMessagePreview';
import { settleGroupPreview } from '../services/groupPreviewSettle';
import { withMockGroup } from '../services/v2/mockGroup';
import { QUOTE_UNREADABLE_TEXT } from '../services/e2ee/decryptState';
import type { ApiLastMessageLike } from '../services/chatMessagePreview';
import {
  deriveConversationMessageKey,
  maybeDecryptContent,
} from '../services/e2ee/conversationCrypto';
import {
  maybeDecryptGroupContent,
} from '../services/e2ee/groupConversationCrypto';
import { decryptIncoming, isV2Envelope } from '../services/e2ee/secureMessaging';
import { senderKeyCacheId } from '../services/e2ee/senderKey';
import { cachedPeerDeviceId } from '../services/e2ee/peerSession';
import { openUnread } from '../services/e2ee/openUnread';
import { SENDER_KEYS_INSTALLED_EVENT } from '../services/e2ee/groupSenderKeys';
import { cachePlaintext, isUnproven, readPlaintext } from '../services/e2ee/sessionStore';
import { isSenderKeyEnvelope } from '../services/e2ee/senderKey';
import { buildGroupKeyring } from '../services/e2ee/groupKeyring';
import {
  readCachedGroupMembers,
  writeCachedGroupMembers,
} from '../services/e2ee/groupMemberCache';
import type { ExtendedMessage } from '../components/types/chat';
import {
  appendCallLogToThreadCache,
  getArchivedConversations,
  getHiddenConversationIds,
  removeArchivedConversation,
  reviveHiddenConversationsWithNewActivity,
  readChatDirectoryCache,
  readRequestCountCache,
  removeHiddenConversation,
  readRequestsSeenCount,
  writeRequestsSeenCount,
  writeChatDirectoryCache,
  writeRequestCountCache,
} from '../services/offlineCache';
import {
  CALL_OUTCOME_EVENT,
  emitCallOutcomeApplied,
  formatCallOutcomeLine,
  type CallOutcomePayload,
} from '../services/callOutcomeBus';
import { persistCallOutcomeChatMessage } from '../services/callLogPersist';
import { normalizeChatUserId } from '../utils/chatUserId';
import { getLocalNickname, setLocalNickname } from '../services/nicknameCache';
import { getPinnedConversationIds, getMutedConversationIds } from '../services/chatPrefs';
import { applyRemoteLook } from '../services/chatLook';

/**
 * Pinned first, then real activity (sortAt). Used by EVERY path that produces a
 * list — fresh fetch, cache restore, identity switch — so a stale persisted
 * order can never resurface. `sortAt` is stamped from the server's
 * lastMessageAt when the rows are mapped, and is persisted with the cache.
 */
export function sortConversations<T extends { pinned?: boolean; sortAt?: number }>(
  rows: T[],
): T[] {
  const byRecency = (a: T, b: T) => (b.sortAt ?? 0) - (a.sortAt ?? 0);
  return [
    ...rows.filter(c => c.pinned).sort(byRecency),
    ...rows.filter(c => !c.pinned).sort(byRecency),
  ];
}

export type ConversationSummary = {
  id: string;
  name: string;
  emoji?: string;
  bgFrom?: string;
  bgTo?: string;
  preview: string;
  time: string;
  unreadCount: number;
  isOnline?: boolean;
  /** ISO or ms from server — shown when peer is not online */
  lastSeenAt?: string | number | null;
  isUnread?: boolean;
  isGroup?: boolean;
  groupName?: string | null;
  groupPhotoUrl?: string | null;
  groupAdminUserIds?: string[];
  isTyping?: boolean;
  avatarUrl?: string | null;
  /** Recipient must accept this REQUESTED chat before replying (server-enforced). */
  needsAcceptance?: boolean;
  /** The server thinks this message request may be spam. */
  maybeSpam?: boolean;
  /** True when the local user sent the initial request and the other side hasn't accepted yet. */
  isSentRequest?: boolean;
  /** Other user in a 1:1 chat — used for E2EE key agreement + previews. */
  peerUserId?: string | null;
  /** Set when the other side of a 1:1 is a Hopenity Page — its profile is /page/{id}, not /user/{id}. */
  peerPageId?: string | null;
  /** Server-provided chat chrome (optional); merged in Inbox with local theme prefs. */
  remoteWallpaperUrl?: string | null;
  remoteThemePresetId?: number | null;
  remoteReactionPalette?: string[] | null;
  /** Peer's Hopenity verification — shows the blue badge after their name. */
  peerIsVerified?: boolean;
  /** From chat list / peer profile — drives home + Story tab rings when set. */
  peerHasActiveStory?: boolean;
  /**
   * Real last-activity timestamp (ms). Kept so ordering survives every path a
   * list can arrive by — server fetch, v1/v2 merge, or the offline cache — and
   * cannot be left stale by whichever one happened to write last.
   */
  sortAt?: number;
  peerStoryCount?: number;
  unviewedStoryCount?: number;
  /** Group-only: userId -> display name, used for "Name: message" previews. */
  groupMemberNames?: Record<string, string>;
  /** Group-only: total member count (including self). */
  groupMemberCount?: number;
  /** Group-only: how many members are currently online. */
  groupOnlineCount?: number;
  /** True when this chat came from the v1 API (has conversationKey). v2-native chats need v2 endpoints. */
  isV1Chat?: boolean;
  /** Set when this is the separate chat of a booking or Hope Wish, not the ordinary chat with this person. */
  bookingId?: number;
  bookingKind?: 'call' | 'wish';
  /** The booking is over: this chat is history. */
  bookingOver?: boolean;
  /** Client-side pin flag — stored in MMKV, pinned chats sort to the top of the inbox. */
  pinned?: boolean;
  /** Client-side mute flag — stored in MMKV, muted chats suppress notifications. */
  isMuted?: boolean;
  messages: ExtendedMessage[];
};

type ChatsContextValue = {
  conversations: ConversationSummary[];
  setConversations: React.Dispatch<React.SetStateAction<ConversationSummary[]>>;
  bumpUnread: (conversationId: string, delta?: number) => void;
  reloadConversations: () => Promise<void>;
  listLoading: boolean;
  /** True while an additional page of chats is being fetched. */
  loadingMoreConversations: boolean;
  hasMoreConversations: boolean;
  loadMoreConversations: () => Promise<void>;
  /** Pending REQUESTED chats folder — surfaced beside Requests UI */
  pendingRequestCount: number;
  /** Call when the Requests folder is opened — clears the badge. */
  markRequestsSeen: () => void;
  /** Optimistic badge change when a request is answered; the next refresh confirms it. */
  adjustRequestCount: (delta: number) => void;
};

const ChatsContext = createContext<ChatsContextValue | null>(null);

/**
 * The parts of the chat list that never change identity. The open thread uses
 * these: with `useChats` it re-rendered on every poll, presence flip or message
 * in any OTHER chat.
 */
type ChatsActions = Pick<ChatsContextValue, 'setConversations' | 'reloadConversations'> & {
  /** Latest list, for reading inside handlers. */
  conversationsRef: React.RefObject<ConversationSummary[]>;
};

const ChatsActionsContext = createContext<ChatsActions | null>(null);

/** Only the number on the Chats tab: with `useChats` every message anywhere rebuilt all the tabs. */
const UnreadChatsContext = createContext(0);
export const useUnreadChatCount = (): number => useContext(UnreadChatsContext);

export function useChatsActions(): ChatsActions {
  const ctx = useContext(ChatsActionsContext);
  if (!ctx) {
    throw new Error('useChatsActions must be used within ChatsProvider');
  }
  return ctx;
}

export function useChats(): ChatsContextValue {
  const ctx = useContext(ChatsContext);
  if (!ctx) {
    throw new Error('useChats must be used within ChatsProvider');
  }
  return ctx;
}

function matchesLocalId(value: string | number | null | undefined, localId: string): boolean {
  if (value == null) return false;
  const v = String(value);
  if (!v) return false;
  const vN = normalizeChatUserId(v) || v;
  if (vN === localId) return true;
  // Numeric page id comparison (e.g. page id 123 passed as "123")
  if (/^\d+$/.test(vN) && /^\d+$/.test(localId) && Number(vN) === Number(localId)) return true;
  return false;
}

function peerSide(
  chat: HopenityChatItem,
  localUserId: string | number,
): 'A' | 'B' | null {
  const localId =
    normalizeChatUserId(localUserId) || String(localUserId ?? '');

  // Check userAId / userAPageId for local side A
  const isLocalA =
    matchesLocalId(chat.userAId, localId) ||
    matchesLocalId(chat.userAPageId, localId);
  // Check userBId / userBPageId for local side B
  const isLocalB =
    matchesLocalId(chat.userBId, localId) ||
    matchesLocalId(chat.userBPageId, localId);

  if (isLocalA) return 'B';
  if (isLocalB) return 'A';

  // Fallback to userId-only comparison for legacy chats
  const a =
    chat.userAId != null && String(chat.userAId) !== ''
      ? String(chat.userAId)
      : '';
  const b =
    chat.userBId != null && String(chat.userBId) !== ''
      ? String(chat.userBId)
      : '';
  const aN = normalizeChatUserId(a) || a;
  const bN = normalizeChatUserId(b) || b;

  if (aN && !bN) return aN !== localId ? 'A' : null;
  if (bN && !aN) return bN !== localId ? 'B' : null;

  if (aN && bN) {
    if (aN !== localId) return 'A';
    if (bN !== localId) return 'B';
  }

  return null;
}

function profileFromParticipants(
  chat: HopenityChatItem,
  localUserId: string | number,
): { name: string; image: string | null } | null {
  const localId =
    normalizeChatUserId(localUserId) || String(localUserId ?? '');
  const parts = chat.participants ?? [];
  for (const p of parts) {
    const pid = String(
      p.user_id ?? (p as { id?: string }).id ?? '',
    );
    const pidN = normalizeChatUserId(pid) || pid;
    if (pidN && pidN !== localId) {
      return { name: p.name ?? 'Chat', image: p.image ?? null };
    }
  }
  return null;
}

/** Other participant in a 1:1 chat (for title/avatar — avoids mixing up A/B). */
function getRemoteParticipantId(
  chat: HopenityChatItem,
  localUserId: string | number,
): string | null {
  const L = normalizeChatUserId(localUserId) || String(localUserId ?? '');

  // In page mode, localUserId is the page's numeric id. Check both userAPageId and userBPageId.
  const isLocalA =
    matchesLocalId(chat.userAId, L) || matchesLocalId(chat.userAPageId, L);
  const isLocalB =
    matchesLocalId(chat.userBId, L) || matchesLocalId(chat.userBPageId, L);

  if (isLocalA && chat.userBId) return String(chat.userBId);
  if (isLocalB && chat.userAId) return String(chat.userAId);

  // Fallback: use userId-only comparison (legacy / USER-mode chats)
  const a =
    chat.userAId != null && String(chat.userAId) !== ''
      ? String(chat.userAId)
      : '';
  const b =
    chat.userBId != null && String(chat.userBId) !== ''
      ? String(chat.userBId)
      : '';

  const aN = normalizeChatUserId(a) || a;
  const bN = normalizeChatUserId(b) || b;

  if (aN && aN !== L) return a;
  if (bN && bN !== L) return b;

  const req =
    chat.requestedById != null && String(chat.requestedById) !== ''
      ? String(chat.requestedById)
      : '';
  const reqN = normalizeChatUserId(req) || req;
  if (reqN && reqN !== L) return req;

  for (const p of chat.participants ?? []) {
    const pid = String(
      p.user_id ?? (p as { id?: string }).id ?? '',
    );
    const pidN = normalizeChatUserId(pid) || pid;
    if (pidN && pidN !== L) return pid;
  }
  return null;
}

/** Profile for a specific user id in this chat row (userA / userB / participants). */
function profileForUserId(
  chat: HopenityChatItem,
  userId: string,
): { name: string; image: string | null } | null {
  const uid = String(userId);
  const a =
    chat.userAId != null && String(chat.userAId) !== ''
      ? String(chat.userAId)
      : '';
  const b =
    chat.userBId != null && String(chat.userBId) !== ''
      ? String(chat.userBId)
      : '';
  if (a && uid === a) return displayParticipantProfile(chat, 'A');
  if (b && uid === b) return displayParticipantProfile(chat, 'B');
  for (const p of chat.participants ?? []) {
    const pid = String(p.user_id ?? (p as { id?: string }).id ?? '');
    if (pid === uid) {
      return { name: p.name ?? 'Chat', image: p.image ?? null };
    }
  }
  return null;
}

function displayParticipantProfile(
  chat: HopenityChatItem,
  side: 'A' | 'B',
): { name: string; image: string | null } {
  const isPage =
    side === 'A' ? chat.userAProfileType === 'PAGE' : chat.userBProfileType === 'PAGE';
  const pageMeta = side === 'A' ? chat.userAPage : chat.userBPage;
  const user = side === 'A' ? chat.userA : chat.userB;
  if (isPage) {
    return {
      name: pageMeta?.name ?? user?.name ?? 'Page',
      image: pageMeta?.image ?? user?.image ?? null,
    };
  }
  return {
    name: user?.name ?? 'Chat',
    image: user?.image ?? null,
  };
}

export function resolveChatTitleForPeer(
  chat: HopenityChatItem,
  localUserId: string | number,
): { name: string; avatarUrl: string | null; isGroup: boolean } {
  // Trust the explicit isGroup flag whenever the server sends one — a 2-person
  // group is still a group and a 1:1 is still a 1:1 regardless of participant
  // count. Only fall back to participant-count when isGroup is entirely absent
  // (legacy data shape), and even then require > 2 (not >= 2): a real 1:1 thread
  // is never a group just because a participants array of length 2 is present.
  // (The old `>= 2` fallback made a 1:1 misclassify as a group whenever any
  // participants array showed up — wrong encryption key + wrong send endpoint.)
  const isGroup =
    typeof chat.isGroup === 'boolean'
      ? chat.isGroup
      : (chat.participants?.length ?? 0) > 2;
  const groupName =
    (chat as any).groupName ||
    chat.participants?.map(p => p.name).filter(Boolean).join(', ');

  if (isGroup) {
    const peerSideLetter = peerSide(chat, localUserId);
    const fromParticipant =
      peerSideLetter == null
        ? profileFromParticipants(chat, localUserId)
        : null;
    const peer = peerSideLetter
      ? displayParticipantProfile(chat, peerSideLetter)
      : fromParticipant ?? { name: 'Chat', image: null };
    return {
      name: groupName || peer.name,
      avatarUrl: peer.image,
      isGroup: true,
    };
  }

  const L = normalizeChatUserId(localUserId) || String(localUserId ?? '');
  const st = String(chat.status ?? '').toUpperCase();
  if (st === 'REQUESTED' && chat.requestedById != null) {
    const rid = normalizeChatUserId(chat.requestedById) || String(chat.requestedById);
    if (rid && rid !== L) {
      const incoming = profileForUserId(chat, rid);
      if (incoming) {
        return {
          name: incoming.name,
          avatarUrl: incoming.image,
          isGroup: false,
        };
      }
    }
    if (rid && rid === L) {
      const otherId = getRemoteParticipantId(chat, localUserId);
      if (otherId) {
        const outgoingPeer = profileForUserId(chat, otherId);
        if (outgoingPeer) {
          return {
            name: outgoingPeer.name,
            avatarUrl: outgoingPeer.image,
            isGroup: false,
          };
        }
      }
    }
  }

  const remoteId = getRemoteParticipantId(chat, localUserId);
  const fromRemoteId = remoteId
    ? profileForUserId(chat, remoteId)
    : null;

  const peerSideLetter = peerSide(chat, localUserId);
  const fromParticipant =
    peerSideLetter == null
      ? profileFromParticipants(chat, localUserId)
      : null;
  const peer =
    fromRemoteId ??
    (peerSideLetter
      ? displayParticipantProfile(chat, peerSideLetter)
      : fromParticipant ?? { name: 'Chat', image: null });

  return {
    name: peer.name,
    avatarUrl: peer.image,
    isGroup: false,
  };
}

function asRecord(o: unknown): Record<string, unknown> | null {
  return o && typeof o === 'object' ? (o as Record<string, unknown>) : null;
}

function coalesceOnline(v: unknown): boolean | undefined {
  if (typeof v === 'boolean') return v;
  if (v === 'true' || v === 1 || v === '1') return true;
  if (v === 'false' || v === 0 || v === '0') return false;
  return undefined;
}

function coalesceLastSeen(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
}

function sameChatParticipant(a?: string | null, b?: string | null): boolean {
  if (a == null || b == null || a === '' || b === '') return false;
  const an = normalizeChatUserId(String(a)) || String(a);
  const bn = normalizeChatUserId(String(b)) || String(b);
  if (an === bn) return true;
  if (/^\d+$/.test(an) && /^\d+$/.test(bn) && Number(an) === Number(bn)) {
    return true;
  }
  return false;
}

/**
 * Best-effort peer presence from chat list row (userA/userB/participants or top-level flags).
 */
function extractPeerPresence(
  chat: HopenityChatItem,
  localUserId: string | number,
): { isOnline?: boolean; lastSeenAt?: string | null } {
  const rid = getRemoteParticipantId(chat, localUserId);

  let isOnline: boolean | undefined;
  let lastSeenAt: string | null = null;

  const row = asRecord(chat);
  if (row) {
    const topOn = coalesceOnline(
      row.peerOnline ?? row.isPeerOnline ?? row.otherUserOnline,
    );
    if (topOn !== undefined) isOnline = topOn;
    const topLs = coalesceLastSeen(
      row.peerLastSeen ?? row.lastSeen ?? row.last_seen,
    );
    if (topLs) lastSeenAt = topLs;
  }

  const tryProfile = (u: unknown, sideUserId?: string | null) => {
    if (!rid || !u) return;
    const r = asRecord(u);
    if (!r) return;
    const candidate = sideUserId
      ? String(sideUserId)
      : String(r.user_id ?? r.userId ?? r.id ?? r._id ?? '');
    if (!sameChatParticipant(candidate, rid)) return;
    const on = coalesceOnline(r.isOnline ?? r.online ?? r.is_active ?? r.active);
    if (on !== undefined) isOnline = on;
    const ls = coalesceLastSeen(
      r.lastSeen ?? r.last_seen ?? r.lastSeenAt ?? r.lastActiveAt ?? r.last_active_at,
    );
    if (ls) lastSeenAt = ls;
  };

  tryProfile(
    chat.userA,
    chat.userAId != null ? String(chat.userAId) : undefined,
  );
  tryProfile(
    chat.userB,
    chat.userBId != null ? String(chat.userBId) : undefined,
  );
  for (const p of chat.participants ?? []) {
    tryProfile(p, undefined);
  }

  return { isOnline, lastSeenAt };
}

function readStoryBoolFromRecord(src: Record<string, unknown>): boolean | undefined {
  let sawFalse = false;
  for (const key of [
    'peerHasActiveStory',
    'peer_has_active_story',
    'hasActiveStory',
    'has_active_story',
    'activeStory',
  ] as const) {
    const v = src[key];
    if (v === true) return true;
    if (v === false) sawFalse = true;
  }
  if (sawFalse) return false;
  return undefined;
}

function readPositiveIntFromRecord(
  src: Record<string, unknown>,
  keys: readonly string[],
): number | undefined {
  for (const k of keys) {
    const v = src[k];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      return Math.min(1_000_000, Math.floor(v));
    }
  }
  return undefined;
}

function readStoryHintsFromChat(
  chat: HopenityChatItem,
  peerUserNorm: string | null,
): {
  peerHasActiveStory?: boolean;
  peerStoryCount?: number;
  unviewedStoryCount?: number;
} {
  let peerHasActiveStory: boolean | undefined;
  let peerStoryCount: number | undefined;
  let unviewedStoryCount: number | undefined;

  const merge = (src: Record<string, unknown> | null) => {
    if (!src) return;
    const b = readStoryBoolFromRecord(src);
    if (b === true) peerHasActiveStory = true;
    else if (peerHasActiveStory !== true && b === false) peerHasActiveStory = false;
    peerStoryCount ??= readPositiveIntFromRecord(src, [
      'peerStoryCount',
      'peer_story_count',
    ]);
    unviewedStoryCount ??= readPositiveIntFromRecord(src, [
      'unviewedStoryCount',
      'unviewed_story_count',
      'peerUnviewedStoryCount',
    ]);
  };

  merge(asRecord(chat));

  if (peerUserNorm) {
    const tryProfile = (u: unknown, sideUserId?: string | null) => {
      const r = asRecord(u);
      if (!r) return;
      const candidate = sideUserId
        ? String(sideUserId)
        : String(r.user_id ?? r.userId ?? r.id ?? r._id ?? '');
      if (!sameChatParticipant(candidate, peerUserNorm)) return;
      merge(r);
    };

    tryProfile(
      chat.userA,
      chat.userAId != null ? String(chat.userAId) : undefined,
    );
    tryProfile(
      chat.userB,
      chat.userBId != null ? String(chat.userBId) : undefined,
    );
    for (const p of chat.participants ?? []) {
      tryProfile(p, undefined);
    }
  }

  return { peerHasActiveStory, peerStoryCount, unviewedStoryCount };
}

/**
 * Whether the OTHER side of a 1:1 chat is a verified Hopenity account. The flag
 * rides on whichever participant object the API version happens to fill in, so
 * check every side rather than assuming userA/userB ordering.
 */
function extractPeerVerified(
  chat: HopenityChatItem,
  localUserId: string | number,
): boolean {
  const rid = getRemoteParticipantId(chat, localUserId);
  if (!rid) return false;

  let verified = false;
  const check = (u: unknown, sideUserId?: string | null) => {
    if (verified || !u) return;
    const r = asRecord(u);
    if (!r) return;
    const candidate = sideUserId
      ? String(sideUserId)
      : String(r.user_id ?? r.userId ?? r.id ?? r._id ?? '');
    if (!sameChatParticipant(candidate, rid)) return;
    if (r.is_verified === true || r.isVerified === true || r.verified === true) {
      verified = true;
    }
  };

  check(chat.userA, chat.userAId != null ? String(chat.userAId) : undefined);
  check(chat.userB, chat.userBId != null ? String(chat.userBId) : undefined);
  for (const p of chat.participants ?? []) check(p, undefined);
  return verified;
}

/**
 * Shown when a list preview genuinely cannot be decrypted on this device.
 * Deliberately not "🔒 Encrypted message": every message is encrypted, so the
 * label told the user nothing and read like an error in their inbox.
 */
const UNREADABLE_PREVIEW = 'Sent a message';

/** Group rows use the app's lock placeholder; "Sent a message" says nothing true there. */
function unreadablePreview(isGroup: boolean | undefined): string {
  return isGroup ? QUOTE_UNREADABLE_TEXT : UNREADABLE_PREVIEW;
}

export function isUnreadablePreview(text: unknown): boolean {
  return text === UNREADABLE_PREVIEW || text === QUOTE_UNREADABLE_TEXT;
}

/**
 * Previews that already failed on this device, keyed by message id. A failed
 * group decrypt walks every known roster plus "roster minus one/two member"
 * guesses — dozens of key derivations — and the list re-maps every row on each
 * 30s poll and after every message, which made the app stutter.
 */
const failedPreviewIds = new Set<string>();

/** Who sent the row's last message, and whether it was edited: both decide how it is read. */
function previewSender(raw: unknown): { senderId: string | null; edited: boolean } {
  const m = (raw ?? {}) as Record<string, any>;
  const id = m.senderUserId ?? m.sender_user_id ?? m.senderId ?? m.sender_id ?? m.sender?.user_id ?? m.sender?.userId ?? m.sender?.id;
  return { senderId: id != null ? String(id) : null, edited: !!(m.editedAt ?? m.edited_at) };
}

function isCipherContent(content: string): boolean {
  return (
    content.startsWith('HC1:') ||
    content.startsWith('HCG1:') ||
    isV2Envelope(content) ||
    isSenderKeyEnvelope(content)
  );
}

/**
 * Plaintext for a chat-list preview, from the same keys the thread uses.
 *
 * Order matters:
 *   1. The plaintext cache — filled whenever the thread, a notification or a
 *      previous list render decrypted this exact message.
 *   2. HC1 (1:1) — deterministic per-conversation key.
 *   3. HCG1 (group) — stable group key plus every roster this device has seen.
 *      This used to require `isE2eeEnabled()` and a participants array on the
 *      list row; neither is needed to READ (the stable key needs no roster), and
 *      v2 rows often omit participants — which is why group previews showed
 *      "Encrypted message" while the open thread read fine.
 */
export function decryptPreviewContent(
  content: unknown,
  ctx: {
    chatId: string;
    messageId?: string | number | null;
    isGroup: boolean;
    localId: string;
    peerUserId?: string | null;
    memberIds?: string[] | null;
    senderId?: string | null;
    edited?: boolean;
  },
): unknown {
  if (typeof content !== 'string' || !isCipherContent(content)) return content;
  const messageId = ctx.messageId != null ? String(ctx.messageId) : '';
  if (isV2Envelope(content) || isSenderKeyEnvelope(content)) {
    // The same call the open chat makes: it saves the text under the message's id, so the chat reads that text later
    // instead of needing the single-use key again. Older messages skipped here keep their own keys.
    if (!messageId || !ctx.chatId) return unreadablePreview(ctx.isGroup);
    const cacheId = senderKeyCacheId(messageId, content, !!ctx.edited);
    decryptIncoming(cacheId, ctx.chatId, cachedPeerDeviceId(ctx.peerUserId ?? '') ?? '', content, undefined, {
      senderUserId: ctx.senderId ?? undefined,
    });
    return readPlaintext(cacheId, ctx.chatId) ?? unreadablePreview(ctx.isGroup);
  }
  const savedId = ctx.edited ? senderKeyCacheId(messageId, content, true) : messageId;
  const cached = messageId ? readPlaintext(savedId, ctx.chatId) : null;
  // Old-format messages open again any time, so a text without a chat is checked instead of trusted.
  if (cached && !isUnproven(savedId, ctx.chatId)) return cached;
  if (messageId && failedPreviewIds.has(messageId)) return unreadablePreview(ctx.isGroup);

  let out: string = content;
  try {
    if (content.startsWith('HCG1:') && ctx.chatId) {
      const roster =
        ctx.memberIds && ctx.memberIds.length > 0
          ? ctx.memberIds
          : readCachedGroupMembers(ctx.chatId);
      out = maybeDecryptGroupContent(content, buildGroupKeyring(ctx.chatId, roster));
    } else if (
      content.startsWith('HC1:') &&
      ctx.peerUserId &&
      ctx.localId &&
      ctx.chatId
    ) {
      out = maybeDecryptContent(
        content,
        deriveConversationMessageKey(ctx.localId, ctx.peerUserId, ctx.chatId),
      );
    }
  } catch {
    out = content;
  }

  if (isCipherContent(out)) {
    if (cached) return cached;
    if (messageId) {
      if (failedPreviewIds.size > 500) failedPreviewIds.clear();
      failedPreviewIds.add(messageId);
    }
    return unreadablePreview(ctx.isGroup);
  }
  if (messageId) cachePlaintext(savedId, out, { chat: ctx.chatId, backedUp: false });
  return out;
}

/** Maps API chat row → home/list row (no seeded GiftedChat messages — Inbox loads history via API). */
export function mapChatItemToSummary(
  chat: HopenityChatItem,
  localUser: { _id: string | number; name: string },
): ConversationSummary {
  const localId =
    normalizeChatUserId(localUser._id) || String(localUser._id ?? '');
  const { name, avatarUrl, isGroup } = resolveChatTitleForPeer(chat, localUser._id);

  const peerUserNorm = !isGroup
    ? (() => {
        const rid = getRemoteParticipantId(chat, localUser._id);
        return rid ? normalizeChatUserId(rid) || rid : null;
      })()
    : null;

  const lastRaw =
    chat.messages?.[0] ??
    (chat.lastMessage ? chat.lastMessage : {});
  const created = lastRaw.createdAt ?? lastRaw.created_at;

  let lastForPreview = lastRaw as ApiLastMessageLike;
  if (typeof lastForPreview?.content === 'string') {
    lastForPreview = {
      ...lastForPreview,
      content: disappearingPreview(
        timerKey(chat.id, isGroup || !(chat as { conversationKey?: unknown }).conversationKey),
        decryptPreviewContent(lastForPreview.content, {
          chatId: String(chat.id ?? ''),
          messageId: (lastForPreview as { id?: string | number }).id ?? null,
          ...previewSender(lastForPreview),
          isGroup,
          localId,
          peerUserId: peerUserNorm,
          memberIds: (chat.participants ?? [])
            .map(p => String((p as any).userId ?? p.user_id ?? (p as any).id ?? ''))
            .filter(Boolean),
        }),
        created ? new Date(created as string | number).getTime() : NaN,
        legacyDisappearingTimer(String(chat.id ?? '')),
      ) as string,
    };
  }

  const lastSenderId = String(
    (lastRaw as { senderId?: string; sender_id?: string }).senderId ??
      (lastRaw as { sender_id?: string }).sender_id ??
      '',
  );
  const lastSenderName = isGroup
    ? ((lastRaw as { sender?: { name?: string } }).sender?.name ??
        (lastSenderId
          ? (chat.participants ?? []).find(
              p => normalizeChatUserId(String((p as any).user_id ?? (p as any).userId ?? '')) === normalizeChatUserId(lastSenderId),
            )?.name
          : undefined))
    : undefined;
  const groupMemberNames: Record<string, string> = {};
  if (isGroup) {
    for (const p of chat.participants ?? []) {
      const uid = normalizeChatUserId(String((p as any).user_id ?? (p as any).userId ?? ''));
      if (uid && p.name) groupMemberNames[uid] = p.name;
    }
  }
  let preview = formatChatListPreview(lastForPreview, localId, { isGroup, senderName: lastSenderName, peerName: name });
  if (isGroup) {
    preview = settleGroupPreview(
      String(chat.id ?? ''),
      String((lastRaw as { id?: string | number }).id ?? ''),
      lastRaw as ApiLastMessageLike,
      preview,
      isUnreadablePreview(lastForPreview.content),
      true,
    );
  }
  const time = formatChatTime(created);

  const isRequested = String(chat.status ?? '').toUpperCase() === 'REQUESTED';
  // Which side of the chat is "us"? In page mode localId is the page's numeric
  // id while requestedById is always a USER id (a page's requests are recorded
  // under its owner's user id), so a plain requestedById === localId comparison
  // misclassifies every request the page itself sent as an incoming one.
  // Resolve the local side first (matches page ids too), then compare
  // requestedById against that side's userId.
  const isLocalSideA =
    matchesLocalId(chat.userAId, localId) || matchesLocalId(chat.userAPageId, localId);
  const isLocalSideB =
    matchesLocalId(chat.userBId, localId) || matchesLocalId(chat.userBPageId, localId);
  const localSideUserId = isLocalSideA
    ? chat.userAId
    : isLocalSideB
    ? chat.userBId
    : null;
  const requestedByLocal =
    chat.requestedById != null &&
    (normalizeChatUserId(String(chat.requestedById)) === localId ||
      (localSideUserId != null &&
        sameChatParticipant(String(chat.requestedById), String(localSideUserId))));
  // Incoming request: the other side initiated it and we haven't accepted yet.
  const needsAcceptance = isRequested && !requestedByLocal;
  // Outgoing request: we initiated it and the other side hasn't accepted yet.
  const isSentRequest = isRequested && requestedByLocal;

  // The peer is the side that isn't us; only that side's PAGE type matters.
  const peerSide = isLocalSideA ? 'B' : isLocalSideB ? 'A' : null;
  const peerPageRaw =
    isGroup || !peerSide
      ? null
      : peerSide === 'A'
      ? chat.userAProfileType === 'PAGE' ? chat.userAPageId : null
      : chat.userBProfileType === 'PAGE' ? chat.userBPageId : null;
  const peerPageId = peerPageRaw != null && String(peerPageRaw) !== '' ? String(peerPageRaw) : null;

  const ct = chat.chatTheme;

  const presence = extractPeerPresence(chat, localUser._id);
  const storyHints = readStoryHintsFromChat(chat, peerUserNorm);

  const chatIdStr = String(chat.id ?? `${chat.userAId ?? ''}-${chat.userBId ?? ''}`);

  // Apply local nickname override: if the user set a nickname for the peer in
  // this conversation, show it instead of the real name in the chat list.
  const displayName =
    !isGroup && peerUserNorm
      ? (getLocalNickname(chatIdStr, peerUserNorm) || name)
      : name;

  const participants = chat.participants ?? [];
  const groupMemberCount = isGroup && participants.length > 0 ? participants.length : undefined;
  const groupOnlineCount = isGroup && participants.length > 0
    ? participants.filter(p => {
        const r = p as Record<string, unknown>;
        return r.isOnline === true || r.online === true || r.is_active === true;
      }).length
    : undefined;

  return {
    id: chatIdStr,
    name: displayName,
    preview,
    time,
    isV1Chat: !!chat.conversationKey,
    ...(chat.booking
      ? { bookingId: chat.booking.id, bookingKind: chat.booking.isHopeWish ? 'wish' as const : 'call' as const, bookingOver: !!chat.booking.ended }
      : null),
    // The chat on screen is read; a directory fetch racing its mark-read must not resurrect the badge.
    unreadCount: isChatOpen(chatIdStr) ? 0 : (chat.unreadCount ?? 0),
    isGroup,
    groupName: isGroup ? ((chat.groupName ?? null) as string | null) : undefined,
    groupPhotoUrl: isGroup ? ((chat.groupPhotoUrl ?? null) as string | null) : undefined,
    groupAdminUserIds: isGroup ? (chat.groupAdminUserIds ?? []) : undefined,
    groupMemberCount,
    groupOnlineCount,
    groupMemberNames: isGroup && Object.keys(groupMemberNames).length > 0 ? groupMemberNames : undefined,
    isUnread: !isChatOpen(chatIdStr) && (chat.unreadCount ?? 0) > 0,
    avatarUrl: isGroup ? (chat.groupPhotoUrl ?? avatarUrl) : avatarUrl,
    isOnline: isGroup ? undefined : presence.isOnline,
    lastSeenAt: isGroup ? null : (presence.lastSeenAt ?? null),
    needsAcceptance,
    maybeSpam: needsAcceptance && !!chat.maybeSpam,
    isSentRequest,
    peerUserId: peerUserNorm,
    peerPageId,
    peerIsVerified: isGroup ? undefined : extractPeerVerified(chat, localUser._id),
    peerHasActiveStory: storyHints.peerHasActiveStory,
    peerStoryCount: storyHints.peerStoryCount,
    unviewedStoryCount: storyHints.unviewedStoryCount,
    remoteWallpaperUrl: ct?.wallpaperUrl ?? null,
    remoteThemePresetId:
      ct?.themePresetId != null ? Number(ct.themePresetId) : null,
    remoteReactionPalette: ct?.reactionEmojiPalette ?? null,
    messages: [],
  };
}

export function ChatsProvider({ children }: { children: React.ReactNode }) {
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);
  const hopenityProfile = useAppSelector(selectHopenityProfile);
  const activePage = useAppSelector(s => s.auth.activePage);
  const localUser = useMemo(() => {
    const id =
      normalizeChatUserId(giftedChatUser?._id) ||
      normalizeChatUserId(hopenityProfile?.userId) ||
      'me';
    return {
      _id: id,
      name:
        giftedChatUser?.name ??
        hopenityProfile?.displayName ??
        'You',
    };
  }, [giftedChatUser, hopenityProfile]);

  const token = useAppSelector(selectAuthToken);
  const [listLoading, setListLoading] = useState(false);
  // Chat list paging. The directory was fetched once at limit 50 with no way to
  // reach anything past that, so accounts with more chats simply could not see
  // them however far they scrolled.
  const CHAT_PAGE_SIZE = 50;
  const [hasMoreConversations, setHasMoreConversations] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [rawRequestCount, setPendingRequestCount] = useState(() => {
    const uid = normalizeChatUserId(
      giftedChatUser?._id ?? hopenityProfile?.userId ?? '',
    );
    return readRequestCountCache(uid) ?? 0;
  });
  const [requestsSeenCount, setRequestsSeenCount] = useState(() => {
    const uid = normalizeChatUserId(
      giftedChatUser?._id ?? hopenityProfile?.userId ?? '',
    );
    return readRequestsSeenCount(uid);
  });
  const [conversations, setConversations] = useState<ConversationSummary[]>(
    () => [],
  );
  // Shared between the presence-socket handler and the REST poll merge — see
  // PRESENCE_GRACE_MS above for why this needs to be one shared clock.
  const lastOnlineAtRef = useRef<Map<string, number>>(new Map());

  useLayoutEffect(() => {
    const uid = String(localUser._id ?? '');
    if (!token || uid === 'me') return;
    const cached = readChatDirectoryCache(uid);
    if (cached && cached.length > 0) {
      const hidden = new Set(getHiddenConversationIds());
      const pinnedIds = new Set(getPinnedConversationIds());
      const visible = cached
        .filter(c => !hidden.has(c.id))
        .map(c => ({ ...c, pinned: pinnedIds.has(c.id) }));
      // Sorted, not replayed. The cache preserves the order it was written in,
      // so without this a cold start showed whatever ordering was persisted
      // before the server-side fix — which is why old chats kept sitting on top.
      setConversations(sortConversations(visible));
    }
  }, [token, localUser._id]);

  const activePageIdRef = useRef<string | null>(activePage?.id ?? null);
  // Always-current ref so the CALL_OUTCOME_EVENT handler can look up a conversation
  // without becoming a stale closure (conversations is not in that effect's deps).
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;

  // Switching identity (personal <-> page, or page <-> page) must NOT leave the
  // previous identity's conversations on screen while the new list loads.
  //
  // This used to keep them deliberately, to avoid a blank frame. But the list
  // carries names and message previews: holding a page's customer conversations
  // on screen after switching to personal — or the operator's private chats
  // after switching INTO a page other staff can operate — leaks one identity's
  // content into another. A loading state is the correct trade here.
  //
  // Personal mode has a cached list keyed to the user, so switching back is
  // still instant; page inboxes are deliberately never cached, so they clear.
  useEffect(() => {
    const prev = activePageIdRef.current;
    const next = activePage?.id ?? null;
    if (prev !== next) {
      activePageIdRef.current = next;
      setListLoading(true);
      if (next) {
        // Entering a page: nothing of the previous identity may remain.
        setConversations([]);
        setPendingRequestCount(0);
      } else {
        // Back to personal: restore this user's own cached list, never the page's.
        const uid = String(localUser?._id ?? '');
        setConversations(
          uid ? sortConversations(readChatDirectoryCache(uid) ?? []) : [],
        );
      }
    }
  }, [activePage, localUser]);

  const reloadConversations = useCallback(async () => {
    if (!token) {
      setConversations([]);
      setPendingRequestCount(0);
      setListLoading(false);
      return;
    }

    setListLoading(true);
    try {
      const { chats, counts, httpStatus, incomplete, v1Missing, suspended } = await fetchHopenityChatDirectory(token, {
        status: 'inbox',
        limit: CHAT_PAGE_SIZE,
        offset: 0,
        localUserId: String(localUser._id ?? ''),
        // When a page is active, fetch that page's conversations
        ...(activePage ? { pageId: Number(activePage.id) } : {}),
      });

      if (httpStatus === 401) {
        void sessionRefused(token);
        return;
      }
      // Suspended by Hopenity's admins: the server refuses every request, so
      // say why and sign out instead of leaving a chat list that silently fails.
      if (suspended) {
        if (store.getState().auth.token !== token) return; // the account before this one
        Dialog.alert(
          'Account suspended',
          'Your Hopenity account has been suspended, so HopeChat is not available. Please contact Hopenity support.',
        );
        endSession(token);
        setConversations([]);
        setPendingRequestCount(0);
        return;
      }

      // A failed request is NOT an empty inbox. Applying it wiped the list until
      // the next successful poll — the "people disappear from my inbox" report.
      if (incomplete) return;

      // A new message after a delete/clear revives the chat.
      reviveHiddenConversationsWithNewActivity(
        new Map(
          (chats as any[]).map(c => {
            const at = c.lastMessageAt ?? c.last_message_at ?? c.lastMessage?.createdAt ?? c.updatedAt;
            const ms = at ? new Date(at).getTime() : 0;
            return [String(c.id ?? ''), Number.isFinite(ms) ? ms : 0] as [string, number];
          }),
        ),
      );
      // The server unarchives a chat when a new message arrives; once it's back
      // in the inbox listing, drop the local Archive snapshot too.
      const inboxIds = new Set((chats as any[]).map(c => String(c.id ?? '')));
      const stillHidden = new Set(getHiddenConversationIds());
      for (const a of getArchivedConversations()) {
        if (inboxIds.has(a.id) && !stillHidden.has(a.id)) removeArchivedConversation(a.id);
      }
      const hidden = new Set(getHiddenConversationIds());
      const pinnedIds = new Set(getPinnedConversationIds());
      const mutedIds = new Set(getMutedConversationIds());
      // In page mode the page is one of the conversation participants, so use
      // the page's ID as the "local" identity to correctly find the peer.
      const effectiveLocalUser = activePage
        ? { _id: activePage.id, name: activePage.name }
        : localUser;
      const mapped = chats
        .map(chat => mapChatItemToSummary(chat, effectiveLocalUser))
        .filter(c => !hidden.has(c.id))
        .map(c => ({
          ...c,
          pinned: pinnedIds.has(c.id),
          isMuted: mutedIds.has(c.id),
        }));
      // Seed the group-member cache from the chat list.
      //
      // Group message keys are derived from the member list, and until it is
      // known a group thread has no key — which is why opening a group flashed
      // "🔒 Decrypting…" while fetchGroupInfo made a round trip. The list
      // response ALREADY carries participants, so every group the user can see
      // gets its key material cached here, long before they tap into one.
      // Opening a group is then instant, the way WhatsApp/Telegram feel,
      // because the key derives synchronously from local storage.
      try {
        for (const c of chats as any[]) {
          if (!c?.isGroup || !c?.id) continue;
          const memberIds: string[] = (c.participants ?? [])
            .map((p: any) => String(p?.user_id ?? '').trim())
            .filter(Boolean);
          if (memberIds.length > 0) {
            writeCachedGroupMembers(String(c.id), memberIds);
          }
        }
      } catch {
        // Never let a cache warm-up break the inbox.
      }

      // Stamp each row with its real activity time, then sort explicitly.
      //
      // "Order preserved from server" was true for a fresh fetch but not for the
      // cache: readChatDirectoryCache replays whatever order was persisted last,
      // so a stale list could keep an old chat pinned to the top even after the
      // server started returning the right order. Sorting here makes the result
      // deterministic no matter which path produced the rows.
      const rawById = new Map<string, any>(chats.map((c: any) => [String(c.id ?? ''), c]));
      const stamped = mapped.map(c => {
        const raw = rawById.get(c.id) ?? {};
        const at =
          raw.lastMessageAt ??
          raw.last_message_at ??
          raw.lastMessage?.createdAt ??
          raw.updatedAt ??
          raw.updated_at ??
          null;
        const ms = at ? new Date(at).getTime() : 0;
        return { ...c, sortAt: Number.isFinite(ms) ? ms : 0 };
      });
      const fresh = sortConversations(stamped);
      const freshIds = new Set(fresh.map(c => c.id));
      // The first page was full, so anything older than its oldest row simply
      // lives on a later page — it was not removed.
      const pageWasFull = chats.length >= CHAT_PAGE_SIZE;
      const oldestFreshAt = fresh.reduce(
        (min, c) => (c.pinned ? min : Math.min(min, c.sortAt ?? 0)),
        Number.POSITIVE_INFINITY,
      );
      // Prefer the server's requested count — the inbox fetch excludes received
      // requests (they live in the Requests folder), so counting needsAcceptance
      // rows in this list always yielded 0 and the Requests badge never showed.
      const newRequestCount =
        typeof counts?.requested === 'number'
          ? counts.requested
          : mapped.filter(c => c.needsAcceptance).length;
      setPendingRequestCount(newRequestCount);
      // A REST snapshot can lag a few seconds behind the live socket state —
      // applying its `isOnline: false` immediately is what let a 30s poll snap
      // a friend back to "offline" for a moment even while the socket had
      // already confirmed them online seconds earlier. Protect anyone seen
      // online within the shared grace window instead of trusting this
      // snapshot's offline verdict outright.
      const now = Date.now();
      setConversations(prevConversations => {
        // Rows the refresh did not return but that still exist: v1 chats when
        // only the v1 merge failed, and chats from pages 2+ (loaded via
        // loadMore). Replacing the list outright dropped both on every 30s poll.
        const carried = prevConversations.filter(c => {
          if (freshIds.has(c.id) || hidden.has(c.id)) return false;
          if (v1Missing && c.isV1Chat) return true;
          return pageWasFull && (c.sortAt ?? 0) <= oldestFreshAt;
        });
        const next = carried.length > 0 ? sortConversations([...fresh, ...carried]) : fresh;
        if (!activePage) {
          writeChatDirectoryCache(String(localUser._id ?? ''), next);
        }
        const prevOnlineById = new Map(
          prevConversations
            .filter(c => c.peerUserId)
            .map(c => [String(c.peerUserId), c.isOnline === true]),
        );
        const prevById = new Map(prevConversations.map(c => [c.id, c]));
        // Keep the previous object for any row that did not actually change, so
        // memoised rows skip re-rendering on every refresh.
        const reuse = <T extends { id: string }>(c: T): T => {
          const old = prevById.get(c.id) as unknown as T | undefined;
          if (!old) return c;
          const keys = Object.keys(c) as Array<keyof T>;
          const same =
            keys.length === Object.keys(old).length &&
            keys.every(k => {
              const a = c[k];
              const b = old[k];
              return a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));
            });
          return same ? old : c;
        };
        return next.map(c => {
          if (c.isGroup || !c.peerUserId) return reuse(c);
          const id = String(c.peerUserId);
          if (c.isOnline) {
            lastOnlineAtRef.current.set(id, now);
            return reuse(c);
          }
          const wasOnline = prevOnlineById.get(id);
          const lastSeen = lastOnlineAtRef.current.get(id) ?? 0;
          if (wasOnline && now - lastSeen < PRESENCE_GRACE_MS) {
            return reuse({ ...c, isOnline: true });
          }
          return reuse(c);
        });
      });
      setHasMoreConversations(chats.length >= CHAT_PAGE_SIZE);
      // Only cache personal-mode results — page inbox is transient and should
      // never appear after switching back to personal account.
      if (!activePage) {
        void openUnread(token, String(localUser._id ?? ''), fresh);
        writeRequestCountCache(String(localUser._id ?? ''), newRequestCount);
      }
    } catch (err) {
      console.error('[ChatsProvider] fetchHopenityChatDirectory error:', err);
    } finally {
      setListLoading(false);
    }
  }, [localUser, token, activePage]);

  /**
   * Append the next page of conversations. Guarded on the loading flag because
   * onEndReached fires repeatedly while a list settles, and each duplicate call
   * would request the same offset.
   */
  const loadMoreConversations = useCallback(async () => {
    if (!token || loadingMore || !hasMoreConversations) return;
    setLoadingMore(true);
    try {
      const { chats } = await fetchHopenityChatDirectory(token, {
        status: 'inbox',
        limit: CHAT_PAGE_SIZE,
        offset: conversationsRef.current.length,
        localUserId: String(localUser._id ?? ''),
        ...(activePage ? { pageId: Number(activePage.id) } : {}),
      });

      if (chats.length === 0) {
        setHasMoreConversations(false);
        return;
      }

      const hidden = new Set(getHiddenConversationIds());
      const pinnedIds = new Set(getPinnedConversationIds());
      const mutedIds = new Set(getMutedConversationIds());
      const effectiveLocalUser = activePage
        ? { _id: activePage.id, name: activePage.name }
        : localUser;

      const mapped = chats
        .map(chat => mapChatItemToSummary(chat, effectiveLocalUser))
        .filter(c => !hidden.has(c.id))
        .map(c => ({
          ...c,
          pinned: pinnedIds.has(c.id),
          isMuted: mutedIds.has(c.id),
        }));

      setConversations(prev => {
        // The server can shift rows between pages as chats reorder by recency,
        // so drop anything already on screen rather than rendering it twice.
        const seen = new Set(prev.map(c => String(c.id)));
        const fresh = mapped.filter(c => !seen.has(String(c.id)));
        if (fresh.length === 0) return prev;
        return [...prev, ...fresh];
      });
      setHasMoreConversations(chats.length >= CHAT_PAGE_SIZE);
    } catch (err) {
      console.error('[ChatsProvider] loadMoreConversations error:', err);
    } finally {
      setLoadingMore(false);
    }
  }, [token, loadingMore, hasMoreConversations, localUser, activePage]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      await reloadConversations();
      if (cancelled) return;
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadConversations]);

  // Re-sort the conversation list every time the app returns to the foreground.
  // This picks up messages sent by others while the app was backgrounded so
  // group and personal chats reflect the correct latest-message order.
  useEffect(() => {
    if (!token) return undefined;
    let lastState = AppState.currentState;
    const sub = AppState.addEventListener('change', nextState => {
      if (lastState !== 'active' && nextState === 'active') {
        void reloadConversations();
      }
      lastState = nextState;
    });
    return () => sub.remove();
  }, [token, reloadConversations]);

  // Poll every 30s while foregrounded so new messages & requests appear without
  // requiring the user to background/foreground the app.
  useEffect(() => {
    if (!token) return undefined;
    const id = setInterval(() => {
      if (AppState.currentState === 'active') {
        void reloadConversations();
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [token, reloadConversations]);

  /**
   * Live chat-list updates.
   *
   * The list previously only refreshed when InboxContext emitted — which it
   * does only for the thread the user currently has open. So a message arriving
   * in any other conversation did not surface until the 30s poll, which is why
   * the inbox felt stale while the thread itself felt live.
   *
   * The server pushes the whole message row, so patch the affected row in place
   * and float it to the top. That is instant and costs no request; the poll
   * still reconciles ordering and counts.
   */
  /**
   * Nicknames and the chat theme are shared by both participants, so a change
   * made on the other device must land here even when the Nicknames / Theme
   * screen isn't mounted.
   */
  /**
   * Typing indicator in the CHAT LIST.
   *
   * ConversationItem already renders `item.isTyping`, but nothing ever set it —
   * only the open thread reacted to typing events, so the list never showed
   * "typing…" the way Messenger does. The server now also emits to the peers'
   * user rooms, which is what makes this reachable without the thread open.
   */
  useEffect(() => {
    if (!token) return undefined;

    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const setTyping = (chatId: string, value: boolean) => {
      setConversations(prev =>
        prev.some(c => String(c.id) === chatId && !!c.isTyping !== value)
          ? prev.map(c =>
              String(c.id) === chatId ? { ...c, isTyping: value } : c,
            )
          : prev,
      );
    };

    const unsubTyping = callSocket.onUserTyping(({ chatId, userId }) => {
      const id = String(chatId);
      // Our own typing must never light up our own row.
      if (localUser?._id && String(userId) === String(localUser._id)) return;
      // Typing indicator off: I don't see anyone else's either (Settings → Typing indicator).
      if (!shouldShowIncomingTyping(getTypingIndicator())) return;
      setTyping(id, true);
      const existing = timers.get(id);
      if (existing) clearTimeout(existing);
      // Safety net for a dropped stop event — matches the thread's own timeout.
      timers.set(id, setTimeout(() => setTyping(id, false), 5000));
    });

    const unsubStopped = callSocket.onUserStoppedTyping(({ chatId, userId }) => {
      const id = String(chatId);
      if (localUser?._id && String(userId) === String(localUser._id)) return;
      const existing = timers.get(id);
      if (existing) clearTimeout(existing);
      timers.delete(id);
      setTyping(id, false);
    });

    return () => {
      unsubTyping();
      unsubStopped();
      // Clear every pending timer, or a backgrounded list leaks one per chat.
      timers.forEach(t => clearTimeout(t));
      timers.clear();
    };
  }, [token, localUser?._id]);

  /**
   * Live "online" dot in the chat list / story strip. The REST conversations
   * payload only carries a snapshot of `isOnline`, stale until the next 30s
   * poll — this subscribes to the backend's `presence_changed` push (already
   * built server-side: socket join `watch_presence`/`unwatch_presence` per
   * friend, broadcasts on their connect/disconnect) so the dot flips near-
   * instantly instead of waiting on the poll.
   */
  useEffect(() => {
    if (!token) return undefined;

    // Going online applies instantly (feels responsive), but going offline is
    // held for a grace period first — a brief network blip otherwise made
    // friends flicker in and out of the active-friends story strip on every
    // reconnect. Coming back online within the window just cancels the timer.
    const offlineTimers = new Map<string, ReturnType<typeof setTimeout>>();

    const applyPresence = (userId: string, isOnline: boolean, lastSeenAt?: string | null) => {
      if (isOnline) lastOnlineAtRef.current.set(userId, Date.now());
      setConversations(prev => {
        let changed = false;
        const next = prev.map(c => {
          if (c.isGroup || !c.peerUserId || String(c.peerUserId) !== String(userId)) {
            return c;
          }
          if (c.isOnline === isOnline) return c;
          changed = true;
          return { ...c, isOnline, lastSeenAt: lastSeenAt ?? c.lastSeenAt };
        });
        return changed ? next : prev;
      });
    };

    const unsubPresence = callSocket.onPresenceChanged(({ userId, isOnline, lastSeenAt }) => {
      const id = String(userId);
      const pending = offlineTimers.get(id);
      if (pending) {
        clearTimeout(pending);
        offlineTimers.delete(id);
      }
      if (isOnline) {
        applyPresence(id, true, lastSeenAt);
        return;
      }
      offlineTimers.set(
        id,
        setTimeout(() => {
          offlineTimers.delete(id);
          applyPresence(id, false, lastSeenAt);
        }, PRESENCE_GRACE_MS),
      );
    });

    return () => {
      unsubPresence();
      offlineTimers.forEach(t => clearTimeout(t));
      offlineTimers.clear();
    };
  }, [token]);

  /** Keep the server's presence-watch set in sync with who's actually on screen. */
  const watchedPresenceRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!token) return undefined;

    const nextIds = new Set(
      conversations
        .filter(c => !c.isGroup && c.peerUserId)
        .map(c => String(c.peerUserId)),
    );
    const prevIds = watchedPresenceRef.current;

    for (const id of nextIds) {
      if (!prevIds.has(id)) callSocket.watchPresence(id);
    }
    for (const id of prevIds) {
      if (!nextIds.has(id)) callSocket.unwatchPresence(id);
    }
    watchedPresenceRef.current = nextIds;

    return undefined;
  }, [token, conversations]);

  useEffect(() => {
    if (!token) return undefined;

    const unsubNicknames = callSocket.onNicknamesUpdated(({ chatId, nicknames }) => {
      const id = String(chatId);
      setConversations(prev =>
        prev.map(c => {
          if (String(c.id) !== id || c.isGroup) return c;
          const peerId = c.peerUserId?.trim();
          if (!peerId) return c;
          const nick = nicknames?.[peerId];
          if (typeof nick === 'string' && nick) {
            setLocalNickname(id, peerId, nick);
            return { ...c, name: nick };
          }
          // Removed on the other end — drop the cached override too.
          setLocalNickname(id, peerId, '');
          return c;
        }),
      );
    });

    const unsubTheme = callSocket.onChatThemeUpdated(({ chatId, theme }) => {
      applyRemoteLook(String(chatId), theme);
    });

    return () => {
      unsubNicknames();
      unsubTheme();
    };
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;

    const unsub = callSocket.onNewMessage(({ chatId, message }) => {
      const id = String(chatId);
      if (!message) {
        void reloadConversations();
        return;
      }

      const senderId = String(
        (message.senderId ?? message.sender_id ?? '') as string,
      );
      const localId = String(localUser._id ?? '');
      const fromMe =
        !!senderId &&
        normalizeChatUserId(senderId) === normalizeChatUserId(localId);

      // A live message is new activity by definition, so a chat the user
      // deleted/cleared comes straight back (WhatsApp behaviour) instead of
      // waiting for a timestamp comparison on the next directory fetch.
      if (getHiddenConversationIds().includes(id)) {
        removeHiddenConversation(id);
      }
      // Same for an archived chat — the server unarchives it on a new message.
      if (getArchivedConversations().some(a => a.id === id)) {
        removeArchivedConversation(id);
      }

      setConversations(prev => {
        const idx = prev.findIndex(c => String(c.id) === id);
        // A brand-new (or just-revived) conversation isn't in the list yet —
        // only then pay for a refetch.
        if (idx === -1) {
          void reloadConversations();
          return prev;
        }

        const target = prev[idx]!;
        // v1 and v2 ids collide: this message belongs to another chat (often a new request).
        if (!target.isGroup && isV2Message(message) === !!target.isV1Chat) {
          void reloadConversations();
          return prev;
        }
        const raw = message as unknown as ApiLastMessageLike & { id?: string | number };
        // Socket rows carry the wire content; the preview must show what the
        // thread shows, never the ciphertext or a lock placeholder.
        const decrypted = {
          ...raw,
          content: disappearingPreview(
            timerKey(id, !!target.isGroup || !target.isV1Chat),
            decryptPreviewContent(raw.content, {
              chatId: id,
              messageId: raw.id ?? null,
              ...previewSender(raw),
              isGroup: !!target.isGroup,
              localId: activePageIdRef.current ?? localId,
              peerUserId: target.peerUserId ?? null,
            }),
            (() => {
              const at = (raw as { createdAt?: string | number; created_at?: string | number }).createdAt ??
                (raw as { created_at?: string | number }).created_at;
              const t = at != null ? new Date(at).getTime() : NaN;
              return Number.isFinite(t) ? t : Date.now();
            })(),
            legacyDisappearingTimer(id),
          ) as string | undefined,
        };
        const senderName =
          (raw as { sender?: { name?: string } }).sender?.name ??
          (senderId ? target.groupMemberNames?.[normalizeChatUserId(senderId) || senderId] : undefined);
        let preview = formatChatListPreview(decrypted, localId, { isGroup: !!target.isGroup, senderName, peerName: target.name });
        if (target.isGroup) {
          preview = settleGroupPreview(
            id,
            String(raw.id ?? ''),
            raw,
            preview,
            isUnreadablePreview(decrypted.content),
            true,
            target.preview,
          );
        }
        const open = isChatOpen(id);
        const updated: ConversationSummary = {
          ...target,
          preview,
          time: 'now',
          sortAt: Date.now(),
          // A message landing in the chat that's on screen is already read.
          unreadCount: open ? 0 : fromMe ? target.unreadCount : target.unreadCount + 1,
          isUnread: open ? false : fromMe ? target.isUnread : true,
        };

        const rest = prev.filter((_, i) => i !== idx);
        // Pinned rows keep their block at the top.
        const pinned = rest.filter(c => c.pinned);
        const unpinned = rest.filter(c => !c.pinned);
        return updated.pinned
          ? [updated, ...pinned, ...unpinned]
          : [...pinned, updated, ...unpinned];
      });
    });

    return () => unsub();
  }, [token, reloadConversations, localUser._id]);

  // Instant reload when something (e.g. FCM new-message notification) fires the event.
  useEffect(() => {
    if (!token) return undefined;
    // Coalesce bursts: every incoming message / edit / reaction fires this, and
    // each used to trigger a full directory refetch on its own.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const restored = [HISTORY_RESTORED_EVENT, SENDER_KEYS_INSTALLED_EVENT].map(e =>
      DeviceEventEmitter.addListener(e, () => void reloadConversations()),
    );
    const unEdited = callSocket.onMessageEdited(() => void reloadConversations());
    const sub = DeviceEventEmitter.addListener(RELOAD_CHAT_LIST_EVENT, () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void reloadConversations();
      }, 600);
    });
    return () => {
      sub.remove();
      restored.forEach(r => r.remove());
      unEdited();
      if (timer) clearTimeout(timer);
    };
  }, [token, reloadConversations]);

  useEffect(() => {
    if (!token) return undefined;
    const sub = DeviceEventEmitter.addListener(
      CALL_OUTCOME_EVENT,
      (p: CallOutcomePayload) => {
        const line = formatCallOutcomeLine(p);

        setConversations(prev => {
          const idx = prev.findIndex(c => c.id === p.conversationId);
          if (idx < 0) return prev;
          const iso = new Date().toISOString();
          const row = {
            ...prev[idx],
            preview: line,
            time: formatChatTime(iso),
            // A call outcome IS new activity (the server writes a call row into
            // the thread). Without bumping sortAt the row jumps to the top now
            // and then falls back on the next sorted load — the list would
            // disagree with itself.
            sortAt: Date.now(),
          };
          const next = [row, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
          const uidStr = String(localUser._id ?? '');
          if (uidStr && uidStr !== 'me') {
            writeChatDirectoryCache(uidStr, next);
          }
          return next;
        });

        const persist = async () => {
          const loc =
            normalizeChatUserId(String(localUser._id ?? '')) ||
            String(localUser._id ?? '');
          let uid = loc;
          let uname =
            typeof localUser.name === 'string' ? localUser.name : 'You';
          if (p.variant === 'incoming_missed') {
            const pu = p.peerUserId?.trim();
            if (pu) {
              uid = normalizeChatUserId(pu) || pu;
              uname = p.peerDisplayName ?? uname;
            }
          }
          const offlineMsg: ExtendedMessage = {
            _id: `call_evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
            text: line,
            createdAt: new Date(),
            user: { _id: uid, name: uname },
            messageKind: 'call_log',
          };

          let finalMsg: ExtendedMessage = offlineMsg;
          let persistedToServer = false;
          // Use conversationsRef to avoid a stale closure (this handler is not
          // re-created when conversations changes).
          const conv = conversationsRef.current.find(c => c.id === p.conversationId);
          // 1:1 unanswered calls: the CALLER is the single writer. Its
          // outgoing_not_connected fires whether the callee declined, missed the
          // ring, or the caller hung up first, so persisting on the callee side too
          // would duplicate the row — the callee receives the caller's row via the
          // normal new_message socket event instead. (The server does not write
          // missed-call rows at hopechat-call-cancel, so skipping both sides left
          // the call absent from both threads.) Group calls have no single caller
          // outcome for the callee, so group incoming_missed stays persisted.
          // The server also writes the "Missed call" row itself at call-cancel
          // (decline, caller gave up, ring timeout) for both inboxes and old
          // apps, so the caller's "No answer" row would be a second card for the
          // same call. 1:1 unanswered calls: nobody on the client persists.
          const callerOwnsOutcome =
            !conv?.isGroup && (p.variant === 'incoming_missed' || p.variant === 'outgoing_not_connected');
          if (callerOwnsOutcome) {
            // The preview update above already gave instant chat-list feedback.
            // If this was a first contact via call the row isn't in the inbox yet —
            // refetch so the caller-created call log surfaces the conversation.
            if (!conv) {
              DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
            }
            return;
          }
          if (token) {
            try {
              // Derive the API generation from the conversation summary so the
              // persisted call log hits the right endpoint (v1 returns 403 for
              // groups AND v2-native DMs).
              const saved = await persistCallOutcomeChatMessage(
                p,
                line,
                token,
                localUser,
                {
                  isGroup: !!conv?.isGroup,
                  useV2: conv ? !!(conv.isGroup || !conv.isV1Chat) : undefined,
                },
              );
              if (saved) {
                finalMsg = saved;
                persistedToServer = true;
              }
            } catch (e) {
              console.warn('[ChatsProvider] persist call log failed', e);
            }
          }

          appendCallLogToThreadCache(p.conversationId, finalMsg);
          emitCallOutcomeApplied({
            conversationId: p.conversationId,
            message: finalMsg,
          });

          // First contact via a call: the conversation row doesn't exist in the
          // inbox yet, so the preview update above was a no-op. Now that the
          // call log exists server-side, refetch the directory so the chat
          // appears instead of silently vanishing.
          if (
            persistedToServer &&
            !conversationsRef.current.some(c => c.id === p.conversationId)
          ) {
            DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
          }
        };
        persist().catch(e => {
          console.warn('[ChatsProvider] persist call log', e);
        });
      },
    );
    return () => sub.remove();
  }, [token, localUser]);

  // The open chat (InboxContext) marks itself read on open, on new arrivals and on leave.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(CHAT_READ_LOCALLY_EVENT, (chatId: string) => {
      setConversations(prev =>
        prev.some(c => c.id === String(chatId) && (c.unreadCount > 0 || c.isUnread))
          ? prev.map(c =>
              c.id === String(chatId) ? { ...c, unreadCount: 0, isUnread: false } : c,
            )
          : prev,
      );
    });
    return () => sub.remove();
  }, []);

  const bumpUnread = useCallback((conversationId: string, delta = 1) => {
    setConversations(prev =>
      prev.map(c =>
        c.id === conversationId
          ? { ...c, unreadCount: Math.max(0, c.unreadCount + delta) }
          : c,
      ),
    );
  }, []);

  // Accepting/declining requests lowers the server count. Without clamping,
  // the seen mark would stay above it and swallow the next genuine arrival.
  useEffect(() => {
    if (rawRequestCount < requestsSeenCount) {
      setRequestsSeenCount(rawRequestCount);
      writeRequestsSeenCount(String(localUser._id ?? ''), rawRequestCount);
    }
  }, [rawRequestCount, requestsSeenCount, localUser._id]);

  // Badge = new requests since the folder was last opened. Opening it once
  // clears the badge; later arrivals push it back above the seen mark.
  const pendingRequestCount = Math.max(0, rawRequestCount - requestsSeenCount);

  const markRequestsSeen = useCallback(() => {
    setRequestsSeenCount(rawRequestCount);
    writeRequestsSeenCount(String(localUser._id ?? ''), rawRequestCount);
  }, [rawRequestCount, localUser._id]);

  // Dev builds only: a demo group with one message of every kind (see mockGroup.ts).
  const shownConversations = useMemo(() => withMockGroup(conversations), [conversations]);

  const adjustRequestCount = useCallback((delta: number) => {
    setPendingRequestCount(n => Math.max(0, n + delta));
  }, []);

  // Accepting or removing a request (also on another device, or by the other person) updates every screen.
  useEffect(() => {
    if (!token) return undefined;
    return callSocket.onRequestChanged(change => {
      DeviceEventEmitter.emit(REQUEST_CHANGED_EVENT, change);
      DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
    });
  }, [token]);

  const value = useMemo(
    () => ({
      adjustRequestCount,
      conversations: shownConversations,
      setConversations,
      bumpUnread,
      reloadConversations,
      listLoading,
      loadingMoreConversations: loadingMore,
      hasMoreConversations,
      loadMoreConversations,
      pendingRequestCount,
      markRequestsSeen,
    }),
    [
      adjustRequestCount,
      bumpUnread,
      shownConversations,
      hasMoreConversations,
      listLoading,
      loadMoreConversations,
      loadingMore,
      markRequestsSeen,
      pendingRequestCount,
      reloadConversations,
    ],
  );

  const shownConversationsRef = useRef(shownConversations);
  shownConversationsRef.current = shownConversations;
  const actions = useMemo<ChatsActions>(
    () => ({ setConversations, reloadConversations, conversationsRef: shownConversationsRef }),
    [reloadConversations],
  );

  const unreadChats = useMemo(
    () => shownConversations.filter(c => !c.needsAcceptance && (c.unreadCount ?? 0) > 0).length,
    [shownConversations],
  );

  return (
    <ChatsActionsContext.Provider value={actions}>
      <UnreadChatsContext.Provider value={unreadChats}>
        <ChatsContext.Provider value={value}>{children}</ChatsContext.Provider>
      </UnreadChatsContext.Provider>
    </ChatsActionsContext.Provider>
  );
}

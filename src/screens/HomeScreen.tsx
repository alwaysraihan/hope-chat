import HistoryNotice from '../components/HistoryNotice';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  DeviceEventEmitter,
  View,
  Text,
  Image,
  FlatList,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Platform,
  Pressable,
} from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Header, { HEADER_HEIGHT, type HeaderChip } from '../components/home/Header';
import StoryItem, { sameTile, type StoryOrigin } from '../components/home/StoryItem';
import HopeSheet from '../components/hope/HopeSheet';
import ConversationItem from '../components/home/ConversationItem';
import ChatMenuSheet from '../components/home/ChatMenuSheet';
import PageSwitcherModal from '../components/home/PageSwitcherModal';
import SwipeRail from '../components/tabs/SwipeRail';
import ChithiCard from '../components/home/ChithiCard';
import { useSealedChithi } from '../components/home/useSealedChithi';
import type { Chirkut } from '../services/chirkutService';
import { OfficialAvatar, OfficialBadge } from '../components/official/OfficialAvatar';
import { callSocket } from '../services/callSocket';
import { useGroupInvites } from '../services/v2/groupInvites';
import { getOfficialAccount, officialAvailable, onOfficialChanged, refreshOfficial } from '../services/v2/officialAccount';
import { Avatar, ErrorState } from '../ui';
import { Lock } from 'lucide-react-native';
import { useShakeToReveal } from '../components/privacy/useShakeToReveal';
import { isChatHidden, isChatInMainList, isChatLocked, isChatUnlocked, lockKeyOf, usePrivacyVersion } from '../services/v2/chatLock';
import { useOpenChat } from '../components/privacy/useOpenChat';
import { useSponsoredAds } from '../components/ads/useSponsoredAd';
import { placeSponsored, type Ad } from '../services/v2/ads';
import { spacing } from '../theme';
import { useColors } from '../context/ThemeContext';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import {
  BottomTabNavigatorParamList,
  RootStackNavigatorParamList,
} from '../types/navigators';
import { CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useChats, RELOAD_CHAT_LIST_EVENT } from '../context/ChatsContext';
import type { ConversationSummary } from '../context/ChatsContext';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import FastImage from '@d11/react-native-fast-image';
import { setStoryFeedRings, type StoryRing } from '../data/storyFeedCache';
import { preloadRings } from '../services/story/storyPreload';
import { onWifi } from '../services/v2/interactive';
import { warmExpression } from '../services/v2/expressionWarm';
import { fetchMyFriendsOrThrow, type HopenityFriend } from '../services/friendsService';
import { storyRingsFromConversations } from '../services/story/buildStoryRings';
import { fetchStoryFeed } from '../services/story/storyApi';
import { STORY_DELETED_EVENT, STORY_POSTED_EVENT } from '../services/story/storyEvents';
import {
  readStoryFeedCache,
  writeStoryFeedCache,
} from '../services/offlineCache';
import { isDmEligibleForStoryStrips } from '../services/story/storyStripEligibility';

import { useAppSelector, useAppDispatch } from '../hooks/redux';
import { refreshChirkutUnread } from '../services/chirkutBadge';
import {
  selectHopenityProfile,
  setActivePage,
} from '../redux/features/auth/authSlice';
import { useT } from '../hooks/useT';
import { normalizeChatUserId } from '../utils/chatUserId';
import { resolveLiveKitRoomName } from '../utils/livekitRoomId';
import {
  consumePendingPeerLink,
  onPeerDeepLink,
  type PeerLinkPayload,
} from '../services/peerDeepLink';
import { openablePeerChatId } from '../utils/openPeerChat';
import { ordinaryChatWith } from '../services/bookingChat';

import { Dialog } from '../components/AppDialog';
import { useTabBarSpace } from '../components/CustomTabBar';
type Props = CompositeScreenProps<
  BottomTabScreenProps<BottomTabNavigatorParamList, 'Home'>,
  NativeStackScreenProps<RootStackNavigatorParamList, 'Search'>
>;

type ChatFilter = 'all' | 'unread' | 'groups' | 'friends';

/**
 * Tabs are a mix of in-place filters and shortcuts: Booking and Requests own
 * full screens already, so tapping them navigates instead of filtering.
 */
type ChatTab =
  | { key: ChatFilter; label: string; kind: 'filter' }
  | { key: 'booking' | 'requests'; label: string; kind: 'route' };

const TABS: ChatTab[] = [
  { key: 'all', label: 'All', kind: 'filter' },
  { key: 'unread', label: 'Unread', kind: 'filter' },
  { key: 'groups', label: 'Groups', kind: 'filter' },
  { key: 'requests', label: 'Requests', kind: 'route' },
  { key: 'friends', label: 'Friends', kind: 'filter' },
];

/** A sealed Chithi letter placed among the chats by time. */
const AD_VIEWABILITY = { itemVisiblePercentThreshold: 60, minimumViewTime: 1000 };
type ListRow = ConversationSummary | { chithi: Chirkut } | { ad: Ad } | { official: true };

const rowAt = (r: ListRow): number =>
  'chithi' in r ? new Date(r.chithi.createdAt).getTime() || 0 : 'ad' in r || 'official' in r ? 0 : r.sortAt ?? 0;

/** The official account slots in by its newest update, like any chat (never pinned). */
function withOfficial(rows: ListRow[], at: number): ListRow[] {
  const i = rows.findIndex(r => !('ad' in r) && !('official' in r) && !(('id' in r) && r.pinned) && rowAt(r) < at);
  const out = rows.slice();
  out.splice(i < 0 ? out.length : i, 0, { official: true });
  return out;
}

/**
 * Letters join the chat rows in time order. Pinned chats stay on top; chats
 * keep their own order and each letter slots in before the first older chat.
 */
function withSealedLetters(chats: ConversationSummary[], letters: Chirkut[]): ListRow[] {
  if (letters.length === 0) return chats;
  const queue = letters
    .map(n => ({ chithi: n, at: new Date(n.createdAt).getTime() || 0 }))
    .sort((a, b) => b.at - a.at);
  const out: ListRow[] = [];
  let i = 0;
  for (const chat of chats) {
    if (!chat.pinned) {
      while (i < queue.length && queue[i].at > (chat.sortAt ?? 0)) out.push({ chithi: queue[i++].chithi });
    }
    out.push(chat);
  }
  while (i < queue.length) out.push({ chithi: queue[i++].chithi });
  return out;
}

const HomeScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const t = useT();
  const [officialTick, setOfficialTick] = useState(0);
  const [hopeOpen, setHopeOpen] = useState(false);
  const wantsHope = (route.params as { hope?: boolean } | undefined)?.hope === true;
  useEffect(() => {
    if (!wantsHope) return;
    setHopeOpen(true);
    (navigation as unknown as { setParams: (p: object) => void }).setParams({ hope: undefined });
  }, [wantsHope, navigation]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const official = useMemo(() => getOfficialAccount(), [officialTick]);
  useEffect(() => {
    const offChanged = onOfficialChanged(() => setOfficialTick(n => n + 1));
    const offSocket = callSocket.onOfficialUpdate(() => { void refreshOfficial(); });
    const app = AppState.addEventListener('change', s => { if (s === 'active') void refreshOfficial(); });
    void refreshOfficial();
    return () => { offChanged(); offSocket(); app.remove(); };
  }, []);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const dispatch = useAppDispatch();
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);
  const token = useAppSelector(s => s.auth.token);
  const profile = useAppSelector(selectHopenityProfile);
  const localUserId = useMemo(
    () =>
      normalizeChatUserId(giftedChatUser?._id) ||
      normalizeChatUserId(profile?.userId) ||
      '',
    [giftedChatUser, profile],
  );

  const privacyVersion = usePrivacyVersion();
  useShakeToReveal(navigation);
  const {
    conversations: allConversations,
    reloadConversations,
    listLoading,
    loadingMoreConversations,
    loadMoreConversations,
    pendingRequestCount,
  } = useChats();
  // Hidden chats and locked chats that opted out of the main list never show here.
  const conversations = useMemo(
    () => allConversations.filter(c => !isChatHidden(lockKeyOf(c)) && isChatInMainList(lockKeyOf(c))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allConversations, privacyVersion],
  );
  const activePage = useAppSelector(state => state.auth.activePage);
  /** The chat being pressed and held. */
  const [menuFor, setMenuFor] = useState<ConversationSummary | null>(null);
  const closeMenu = useCallback(() => setMenuFor(null), []);
  const sp = useSponsoredAds({
    enabled: !activePage,
    onPrefs: () => navigation.navigate('AdPreferences'),
  });
  // An ad counts as seen only after most of its row was on screen for a second.
  const onAdsVisible = sp.onVisible;
  /** Rows of the "All" list; 0 on the other tabs, which carry no ads. */
  const allRows = useRef(0);
  const onListViewable = useCallback(
    ({ viewableItems }: { viewableItems: Array<{ item: ListRow; index?: number | null }> }) => {
      if (!allRows.current || viewableItems.length === 0) return;
      onAdsVisible(
        viewableItems.flatMap(v => ('ad' in v.item ? [v.item.ad] : [])),
        Math.max(...viewableItems.map(v => v.index ?? 0)),
        allRows.current,
      );
    },
    [onAdsVisible],
  );
  // Sealed Chithi letters sit in the list as ordinary rows (opened with a tap).
  const { letters: sealedLetters, link: chithiLink } = useSealedChithi(token, activePage ? activePage.id : null);
  // চিরকুট is its own tab now; keep its badge fresh whenever the chat list shows.
  useFocusEffect(
    React.useCallback(() => {
      refreshChirkutUnread(token, activePage ? activePage.id : null);
    }, [token, activePage]),
  );

  // Pull-to-refresh only. Background reloads (tab focus, page switch) used to
  // drive the same RefreshControl, so simply switching tabs threw a spinner in
  // and pushed the whole list down — a visible jolt on every navigation.
  const [manualRefreshing, setManualRefreshing] = useState(false);

  // ── Chat list filter tabs ─────────────────────────────────────────────────
  const [activeFilter, setActiveFilter] = useState<ChatFilter>('all');
  const [friends, setFriends] = useState<HopenityFriend[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  // First page answered (even with zero friends) vs. the request failed. Keeps "no friends" and "couldn't load" apart.
  const [friendsLoaded, setFriendsLoaded] = useState(false);
  const [friendsError, setFriendsError] = useState(false);
  /** null until the first page lands; false once the server runs out. */
  const [friendsHasMore, setFriendsHasMore] = useState(true);

  useFocusEffect(
    useCallback(() => {
      reloadConversations().catch(() => undefined);


      return undefined;
    }, [reloadConversations, token]),
  );

  const directChats = useMemo(() => {
    const rows = conversations.filter(c => !c.isGroup);
    const byId = new Map<string, ConversationSummary>();
    for (const c of rows) {
      byId.set(String(c.id), c);
    }
    return [...byId.values()];
  }, [conversations]);

  const onlinePeers = useMemo(
    () =>
      directChats
        .filter(c => isDmEligibleForStoryStrips(c) && c.isOnline === true)
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
        ),
    [directChats],
  );

  /**
   * Few people online: fill the row with the friends active most recently
   * (last seen, else latest chat) so it never looks empty or jumps in size.
   */
  const STRIP_MIN = 8;
  const recentPeers = useMemo(() => {
    if (onlinePeers.length >= STRIP_MIN) return [];
    const online = new Set(onlinePeers.map(c => c.id));
    const at = (c: (typeof directChats)[number]) => {
      const seen = c.lastSeenAt ? new Date(c.lastSeenAt).getTime() : 0;
      return Math.max(Number.isFinite(seen) ? seen : 0, c.sortAt ?? 0);
    };
    return directChats
      .filter(c => isDmEligibleForStoryStrips(c) && !online.has(c.id))
      .sort((a, b) => at(b) - at(a))
      .slice(0, STRIP_MIN - onlinePeers.length);
  }, [directChats, onlinePeers]);

  const activePeers = useMemo(() => [...onlinePeers, ...recentPeers], [onlinePeers, recentPeers]);


  // ── Real story feed (same backend as the Stories tab) ─────────────────────
  // The tray used to fabricate rings from the conversation list (picsum.photos
  // placeholder images) — this pulls the actual GET /api/v1/stories feed so
  // the strip shows real stories, matching StoryScreen.tsx exactly.
  const userId = profile?.userId ?? 'me';
  const [apiRings, setApiRings] = useState<StoryRing[]>([]);
  const storyCacheLoaded = useRef(false);
  useEffect(() => {
    if (storyCacheLoaded.current || userId === 'me') return;
    storyCacheLoaded.current = true;
    const cached = readStoryFeedCache(userId);
    if (cached && cached.length > 0) setApiRings(cached);
  }, [userId]);

  const loadStoryFeed = useCallback(async () => {
    try {
      const fetched = await fetchStoryFeed(token);
      if (fetched.length > 0) {
        setApiRings(fetched);
        writeStoryFeedCache(userId, fetched);
      }
    } catch {
      /* keep whatever is already on screen */
    }
  }, [token, userId]);

  useEffect(() => {
    loadStoryFeed();
  }, [loadStoryFeed]);

  // A story deleted from the viewer only updated the viewer's own local
  // cache — this screen keeps an independent copy of the feed, so without
  // this it kept showing the deleted story until the next mount/focus
  // refetch (which itself silently no-ops on an empty result).
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      STORY_DELETED_EVENT,
      ({ storyId }: { storyId: string }) => {
        setApiRings(prev => {
          const next = prev
            .map(r => ({ ...r, slides: r.slides.filter(s => s.id !== storyId) }))
            .filter(r => r.slides.length > 0);
          if (userId !== 'me') writeStoryFeedCache(userId, next);
          return next;
        });
      },
    );
    return () => sub.remove();
  }, [userId]);

  // Mirrors the delete-sync effect above, for the opposite direction: a
  // freshly-posted story is merged in immediately instead of waiting for the
  // feed listing endpoint to catch up with what was just written.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      STORY_POSTED_EVENT,
      ({ ring: posted }: { ring: StoryRing }) => {
        setApiRings(prev => {
          const existing = prev.find(r => r.id === posted.id);
          const next = existing
            ? prev.map(r =>
                r.id === posted.id
                  ? { ...r, slides: [...posted.slides, ...r.slides] }
                  : r,
              )
            : [posted, ...prev];
          if (userId !== 'me') writeStoryFeedCache(userId, next);
          return next;
        });
      },
    );
    return () => sub.remove();
  }, [userId]);

  // Pull-to-refresh previously only reloaded conversations, never the story
  // feed — if that one fetchStoryFeed() call on mount/focus silently failed
  // (fetchStoryFeed swallows its own errors and returns []), a newly-posted
  // story could be stuck missing from the strip indefinitely with no way to
  // retry short of leaving and re-entering the screen.
  const handleManualRefresh = useCallback(async () => {
    setManualRefreshing(true);
    try {
      await Promise.all([reloadConversations(), loadStoryFeed()]);
    } finally {
      setManualRefreshing(false);
    }
  }, [reloadConversations, loadStoryFeed]);

  useFocusEffect(
    useCallback(() => {
      loadStoryFeed().catch(() => {});
    }, [loadStoryFeed]),
  );

  const isMyRing = useCallback(
    (r: StoryRing) => {
      if (activePage) {
        const pageId = String(activePage.id);
        return !!r.isPage && (r.authorId === pageId || r.authorPublicId === pageId);
      }
      if (r.isPage) return false;
      // Two independent id spaces exist for "me" (numeric DB id vs public
      // user_id) and which one `profile.userId` resolves to isn't guaranteed
      // — localUserId already carries the same giftedChatUser._id-first
      // fallback used for every other "is this me" check in this file
      // (navigateInboxForPeer, etc.), so check both instead of trusting
      // profile.userId alone to have landed in the id space the story API
      // happens to compare against.
      const mine = new Set(
        [localUserId, profile?.userId].filter(Boolean).map(String),
      );
      return mine.has(String(r.authorId ?? '')) || mine.has(String(r.authorPublicId ?? ''));
    },
    [activePage, profile?.userId, localUserId],
  );

  /** Real API rings; fall back to conversation-derived placeholders only if the feed is empty. */
  const storyRings = useMemo(() => {
    if (apiRings.length > 0) return apiRings;
    return storyRingsFromConversations(conversations);
  }, [apiRings, conversations]);

  /** Everyone else's rings — "Your story" is its own fixed first tile, not part of this list. */
  const friendsRings = useMemo(
    () => storyRings.filter(r => !isMyRing(r)),
    [storyRings, isMyRing],
  );

  const isScreenFocused = useIsFocused();
  // Once the chat list has settled: the first stories, and the stickers and GIFs this person uses.
  useEffect(() => {
    if (!isScreenFocused || listLoading) return undefined;
    onWifi(); // starts asking, so the answer is there in time
    const timer = setTimeout(() => {
      preloadRings(friendsRings);
      void warmExpression().catch(() => undefined);
    }, 2000);
    return () => clearTimeout(timer);
  }, [friendsRings, isScreenFocused, listLoading]);

  /** Your own active story, if you have one — drives whether the "Your story"
   * tile opens the viewer (Hopenity's pattern: tap avatar = view, tap the +
   * badge = add) or falls through to creating a new one. */
  const myRing = useMemo(() => storyRings.find(isMyRing), [storyRings, isMyRing]);

  // Locked chats go through the unlock screen first (useOpenChat).
  const navigateInbox = useOpenChat(navigation as any);

  // Open or create a 1-to-1 chat for a hopechat://peer/{userId} deep link.
  // For existing conversations: navigate immediately with the real conversationId.
  // For new conversations: call POST /api/v1/chats to get or create a real
  // conversationId before navigating (same pattern as FB Messenger — thread is
  // provisioned server-side so InboxScreen has a valid ID from the first render).
  const navigateInboxForPeer = useCallback(
    async ({ peerId, displayName, avatarUrl, chatId, senderPageId, senderPageName, senderPageImage, targetPageId, share }: PeerLinkPayload) => {
      // A thread/<id> link carries no peerId — the chatId alone identifies the
      // conversation, so skip the peer lookup entirely and open it directly.
      if (!peerId && chatId) {
        navigation.navigate('Inbox', {
          conversationId: chatId,
          displayName: displayName ?? undefined,
          avatarUrl: avatarUrl ?? null,
          pendingShare: share ?? undefined,
        });
        return;
      }
      // In page mode the current conversations list holds personal chats, not page
      // chats — skip the local lookup and always provision via the API so the
      // conversation is stored with the correct page identity on the server.
      // Same when TARGETING a page: peerId is the page owner's userId, so the
      // local lookup would wrongly match a personal chat with the owner instead
      // of the page conversation — always resolve via the API.
      const personalFromPage = !!activePage && !senderPageId && !!peerId;
      // A link to a person is from the person, not from the page that happens to be open.
      if (personalFromPage) dispatch(setActivePage(null));
      const existing = senderPageId || targetPageId || personalFromPage
        ? undefined
        : ordinaryChatWith(conversations, peerId);

      let conversationId: string;
      if (existing) {
        conversationId = String(existing.id);
      } else if (chatId && !senderPageId && !targetPageId) {
        conversationId = chatId;
      } else {
        const realId = await openablePeerChatId({ userId: peerId, name: displayName, token, senderPageId, targetPageId });
        if (!realId) return;
        conversationId = realId;
        // Switch to page mode AFTER the chat is provisioned on the server so
        // the inbox reload (triggered by activePage change) can immediately
        // find the new conversation — avoids the race where reload runs before
        // the chat row exists in the DB.
        if (senderPageId) {
          dispatch(setActivePage({
            id: senderPageId,
            name: senderPageName ?? '',
            image: senderPageImage ?? null,
          }));
        }
        // Belt-and-suspenders: emit reload event so the inbox refreshes even
        // if the activePage dep-chain doesn't retrigger fast enough.
        DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
      }

      // Build a reliable seed so InboxScreen always has the peer's info even
      // before the conversation row appears in the chat list.
      const seed = existing ?? {
        id: conversationId,
        name: displayName ?? '',
        avatarUrl: avatarUrl ?? null,
        peerUserId: peerId,
        isGroup: false,
        // New conversations start as REQUESTED — the banner will guide the
        // recipient through acceptance.  The sender can write freely.
        needsAcceptance: false,
        preview: '',
        time: '',
        unreadCount: 0,
        messages: [],
      };

      navigation.navigate('Inbox', {
        conversationId,
        displayName: displayName ?? existing?.name ?? '',
        avatarUrl: avatarUrl ?? existing?.avatarUrl ?? null,
        pendingShare: share ?? undefined,
        liveKitRoom: resolveLiveKitRoomName({
          conversationId,
          peerUserId: peerId,
          localUserId,
        }),
        seedConversation: seed,
      });
    },
    [navigation, conversations, localUserId, token, dispatch, activePage],
  );

  // Runtime deep link — app already running / backgrounded.
  useEffect(() => {
    return onPeerDeepLink(payload => navigateInboxForPeer(payload));
  }, [navigateInboxForPeer]);

  // Cold-start deep link — wait for the list to finish loading, then consume.
  useEffect(() => {
    if (listLoading) return;
    const payload = consumePendingPeerLink();
    if (!payload) return;
    navigateInboxForPeer(payload);
  }, [listLoading, navigateInboxForPeer]);

  /** Open the viewer positioned on one specific ring (by ring id). */
  const openStoryViewerFor = useCallback(
    (ringId: string, origin?: StoryOrigin) => {
      if (storyRings.length === 0) {
        Dialog.alert(t.stories_title, t.no_stories_chats);
        return;
      }
      setStoryFeedRings(storyRings);

      // friendsRings can be reordered/filtered relative to storyRings, so
      // resolve by id rather than trusting the tapped index.
      const idx = storyRings.findIndex(r => String(r.id) === String(ringId));

      const parentNav = navigation.getParent();
      if (parentNav) {
        (
          parentNav as { navigate: (n: string, p: object) => void }
        ).navigate('StoryViewer', { ringIndex: idx >= 0 ? idx : 0, origin });
      }
    },
    [storyRings, navigation, t.no_stories_chats, t.stories_title],
  );

  /** "Your story" tile — own avatar with a + badge, opens the composer. */
  // In Page mode, "My Story" must reflect the Page's identity — isMyRing
  // already branches on activePage to match/create page-owned rings, but
  // this tile's own avatar/name were always the personal profile regardless,
  // so posting/viewing looked like it was happening as you even while a
  // page was active.
  const myStoryTile = useMemo(
    () => ({
      isAdd: true as const,
      id: 'my_story',
      name: activePage ? activePage.name : 'My Story',
      avatarUrl: activePage?.image ?? profile?.avatarUrl ?? null,
    }),
    [activePage, profile?.avatarUrl],
  );

  const openCreateStory = useCallback(() => {
    const parentNav = navigation.getParent();
    const target = (parentNav ?? navigation) as {
      navigate: (n: string) => void;
    };
    target.navigate('CreateStory');
  }, [navigation]);

  /** Unified strip: "Your story" first, then active/suggested friends, then everyone's story rings. */
  const combinedStripItems = useMemo(() => {
    const items: Array<{
      id: string;
      name: string;
      avatarUrl?: string | null;
      isAdd?: boolean;
      active?: boolean;
      /** Has a live story — draws the ring border so it visibly reads as a story card. */
      hasStory?: boolean;
      /** All of that story's slides have been viewed — ring shows muted instead of bright. */
      storySeen?: boolean;
      onPress: (origin?: StoryOrigin) => void;
    }> = [
      {
        id: 'my_story',
        name: myStoryTile.name,
        avatarUrl: myStoryTile.avatarUrl,
        isAdd: true,
        hasStory: !!myRing,
        storySeen: myRing ? myRing.slides.every(s => s.isViewed) : false,
        // One circle does both jobs: with a story of your own it asks whether to watch it or add another.
        onPress: myRing
          ? origin =>
              Dialog.alert(t.my_story, undefined, [
                { text: t.view_story, onPress: () => openStoryViewerFor(myRing.id, origin) },
                { text: t.add_story, onPress: openCreateStory },
                { text: t.cancel, style: 'cancel' },
              ])
          : openCreateStory,
      },
    ];
    // A friend who is both active/suggested AND has a live story must not
    // appear twice — one tile that opens their story (story takes priority
    // as the click target) but still shows the active dot if they're online.
    const ringByAuthorId = new Map<string, StoryRing>();
    for (const r of friendsRings) {
      if (r.authorPublicId) ringByAuthorId.set(String(r.authorPublicId), r);
      if (r.authorId) ringByAuthorId.set(String(r.authorId), r);
    }
    const onlineByAuthorId = new Map<string, boolean>();
    for (const c of activePeers) {
      if (c.peerUserId) onlineByAuthorId.set(String(c.peerUserId), c.isOnline === true);
    }

    // Order: unseen stories first, then people (online, then recently active),
    // then stories already watched.
    const ringItem = (r: StoryRing) => {
      const authorId = String(r.authorPublicId ?? r.authorId ?? '');
      return {
        id: `ring_${r.id}`,
        name: r.name,
        avatarUrl: r.avatarUri ?? null,
        active: authorId ? onlineByAuthorId.get(authorId) === true : false,
        hasStory: true,
        storySeen: r.slides.every(s => s.isViewed),
        onPress: (origin?: StoryOrigin) => openStoryViewerFor(r.id, origin),
      };
    };
    const rings = friendsRings.map(ringItem);
    items.push(...rings.filter(r => !r.storySeen));
    for (const c of activePeers) {
      const pid = c.peerUserId ? String(c.peerUserId) : '';
      if (pid && ringByAuthorId.has(pid)) continue; // shown as their story tile
      items.push({
        id: `active_${c.id}`,
        name: c.name,
        avatarUrl: c.avatarUrl ?? null,
        active: c.isOnline === true,
        onPress: () => navigateInbox(c),
      });
    }
    items.push(...rings.filter(r => r.storySeen));
    return items;
  }, [myStoryTile, openCreateStory, myRing, activePeers, navigateInbox, friendsRings, openStoryViewerFor, t]);

  const renderConversation = useCallback(
    ({ item }: { item: ListRow }) =>
      'official' in item ? (
        <ConversationItem
          item={{
            id: official.id,
            name: official.name,
            preview: official.lastPreview || 'Official HopeChat updates',
            time: official.lastPreview ? official.lastTime : '',
            unreadCount: official.unread,
          }}
          avatarNode={<OfficialAvatar size={54} />}
          nameSuffix={<OfficialBadge />}
          onPress={() => navigation.navigate('OfficialChat')}
        />
      ) : 'chithi' in item ? (
        <ChithiCard
          note={item.chithi}
          onPress={() => navigation.navigate('ChirkutNote', { note: item.chithi, link: chithiLink, sealed: true })}
        />
      ) : 'ad' in item ? (
        sp.renderAd(item.ad)
      ) : (
      <ConversationItem
        item={
          isChatLocked(lockKeyOf(item)) && !isChatUnlocked(lockKeyOf(item))
            ? { ...item, pinned: !!item.pinned, muted: !!item.isMuted, preview: 'Locked chat', unreadCount: 0, isUnread: false, isTyping: false }
            : { ...item, pinned: !!item.pinned, muted: !!item.isMuted }
        }
        previewIconNode={
          isChatLocked(lockKeyOf(item)) && !isChatUnlocked(lockKeyOf(item)) ? (
            <Lock size={14} color={colorss.textSecondary} />
          ) : undefined
        }
        onPress={() => navigateInbox(item)}
        onLongPress={() => setMenuFor(item)}
      />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigation, navigateInbox, chithiLink, sp.ads, colorss, privacyVersion, official],
  );

  const unreadChatCount = useMemo(
    () => conversations.filter(c => !c.needsAcceptance && (c.unreadCount ?? 0) > 0).length + sealedLetters.length,
    [conversations, sealedLetters.length],
  );

  // Switching into page mode hides the Friends tab; don't strand the user on
  // a filter whose chip is no longer there.
  useEffect(() => {
    if (activePage && activeFilter === 'friends') setActiveFilter('all');
  }, [activePage, activeFilter]);

  const filteredConversations = useMemo<ListRow[]>(() => {
    switch (activeFilter) {
      case 'unread':
        return withSealedLetters(conversations.filter(c => (c.unreadCount ?? 0) > 0), sealedLetters);
      case 'groups':
        return conversations.filter(c => !!c.isGroup);
      default: {
        let rows = withSealedLetters(conversations, sealedLetters);
        if (officialAvailable() && !activePage) rows = withOfficial(rows, official.lastAt);
        // Sponsored rows, only on the plain "All" list.
        if (!sp.ads.length) return rows;
        return placeSponsored(rows as any[], sp.ads).map(p => (p.kind === 'ad' ? { ad: p.ad } : p.row)) as ListRow[];
      }
    }
  }, [activeFilter, conversations, sealedLetters, sp.ads, official, activePage]);
  useEffect(() => { allRows.current = activeFilter === 'all' ? filteredConversations.length : 0; }, [activeFilter, filteredConversations]);

  const FRIENDS_PAGE_SIZE = 30;

  /**
   * Friends load a page at a time and append on scroll. Guarded by a loading
   * flag so onEndReached — which fires repeatedly while the list settles —
   * can't stack duplicate requests for the same offset.
   */
  const loadFriends = useCallback(
    async (reset: boolean) => {
      const myId = normalizeChatUserId(profile?.userId);
      if (!myId || friendsLoading) return;
      if (!reset && !friendsHasMore) return;

      setFriendsLoading(true);
      setFriendsError(false);
      try {
        const offset = reset ? 0 : friends.length;
        const page = await fetchMyFriendsOrThrow(myId, token, {
          limit: FRIENDS_PAGE_SIZE,
          offset,
        });

        setFriends(prev => {
          const next = reset ? page.friends : [...prev, ...page.friends];
          // The endpoint can repeat rows across pages when the underlying
          // order shifts; dedupe so keys stay unique and nobody appears twice.
          const seen = new Set<string>();
          return next.filter(f =>
            seen.has(f.userId) ? false : (seen.add(f.userId), true),
          );
        });

        setFriendsLoaded(true);
        const received = offset + page.friends.length;
        setFriendsHasMore(
          page.friends.length >= FRIENDS_PAGE_SIZE &&
            (page.total == null || received < page.total),
        );
      } catch {
        setFriendsError(true);
      } finally {
        setFriendsLoading(false);
      }
    },
    [friends.length, friendsHasMore, friendsLoading, profile?.userId, token],
  );

  // First page loads when the tab is opened.
  useEffect(() => {
    if (activeFilter !== 'friends') return;
    if (friends.length > 0 || friendsLoading || friendsLoaded || friendsError) return;
    void loadFriends(true);
  }, [activeFilter, friends.length, friendsLoading, friendsLoaded, friendsError, loadFriends]);

  const openFriendChat = useCallback(
    (friend: HopenityFriend) => {
      void navigateInboxForPeer({
        peerId: friend.userId,
        displayName: friend.name,
        avatarUrl: friend.avatarUrl ?? undefined,
      });
    },
    [navigateInboxForPeer],
  );

  // The Stories row always renders — it holds the user's own "Your story" tile.
  const showStoryStrips = true;

  const tabBarSpace = useTabBarSpace();
  const styles = useMemo(() => StyleSheet.create({
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 20,
      paddingTop: 4,
      paddingBottom: 10,
    },
    filterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colorss.bubbleIn,
    },
    chipBadge: {
      minWidth: 18,
      height: 18,
      borderRadius: 9,
      paddingHorizontal: 5,
      backgroundColor: colorss.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipBadgeOnSelected: {
      backgroundColor: '#FFFFFF',
    },
    chipBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    chipBadgeTextOnSelected: {
      color: colorss.primary,
    },
    filterChipOn: {
      backgroundColor: colorss.primary,
    },
    filterChipText: {
      fontSize: 13,
      fontWeight: '600',
      color: colorss.textPrimary,
    },
    filterChipTextOn: {
      color: '#FFFFFF',
    },
    friendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    friendAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colorss.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    friendInitial: {
      color: '#FFFFFF',
      fontSize: 17,
      fontWeight: '700',
    },
    friendsFooter: {
      paddingVertical: 16,
    },
    friendName: {
      flex: 1,
      fontSize: 15,
      fontWeight: '600',
      color: colorss.textPrimary,
    },
    safeArea: {
      flex: 1,
      // `white` resolves to #0A0A0A in dark mode (a near-black surface tone,
      // not true black) — the page itself should be pure black there, same
      // as the bottom nav, so use the actual background token.
      backgroundColor: colorss.white,
    },
    container: { flex: 1 },
    // Styled to match ConversationItem so it reads as the first chat row,
    // not a banner bolted above the list.
    bookingBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 20,
      paddingVertical: 8,
    },
    bookingCount: {
      color: colorss.primary,
      fontWeight: '700' as const,
    },
    bookingViewBtn: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colorss.primary,
    },
    bookingViewBtnText: {
      fontSize: 12.5,
      fontWeight: '700' as const,
      color: '#FFFFFF',
    },
    bookingAvatar: {
      width: 52,
      height: 52,
      borderRadius: 26,
    },
    bookingBannerText: {
      flex: 1,
      minWidth: 0,
    },
    bookingTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: colorss.textPrimary,
      marginBottom: 3,
    },
    bookingSub: {
      fontSize: 13,
      color: colorss.textSecondary,
    },
    storySection: {
      paddingBottom: 4,
      paddingTop: 2,
    },
    storyStripRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingLeft: spacing.xl,
      paddingRight: 8,
      gap: 8,
    },
    storyStripFlex: {
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 0,
    },
    storiesListInner: {
      paddingVertical: 4,
      paddingRight: 8,
      gap: 12,
    },
    messagesHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    messagesHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    requestsPillRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    requestsLabel: {
      color: colorss.primary,
    },
    sectionLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: colorss.textPrimary,
      letterSpacing: 0.08 * 11,
    },
    emptyState: {
      alignItems: 'center',
      paddingTop: 40,
    },
    emptyText: {
      color: colorss.textSecondary,
      fontSize: 14,
    },
    requestBadge: {
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      paddingHorizontal: 6,
      backgroundColor: colorss.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    requestBadgeText: {
      color: '#fff',
      fontSize: 11,
      fontWeight: '700' as const,
    },
  }), [colorss]);

  // StoryItem only repaints when what it shows changes, so its handlers look up
  // the newest tile at press time instead of keeping the first one.
  // The same tiles keep the same array, so a new message does not walk through every story.
  const shownStrip = useRef(combinedStripItems);
  const stripItems = useMemo(() => {
    const was = shownStrip.current;
    const same = was.length === combinedStripItems.length && was.every((x, i) => sameTile({ item: x }, { item: combinedStripItems[i] }));
    if (!same) shownStrip.current = combinedStripItems;
    return shownStrip.current;
  }, [combinedStripItems]);
  const stripRef = useRef(combinedStripItems);
  stripRef.current = combinedStripItems;
  const renderStoryItem = useCallback(
    ({ item }: { item: (typeof combinedStripItems)[number] }) => {
      const latest = () => stripRef.current.find(x => x.id === item.id) ?? item;
      return (
        <StoryItem
          item={item}
          onPress={origin => latest().onPress(origin)}
        />
      );
    },
    [],
  );

  // An element, not a component: FlatList mounts a component prop as its own
  // type, so a new function after every poll, message or presence change
  // remounted the whole story strip (avatars reloaded, strip scrolled back,
  // header height jumped). An element is updated in place instead.
  const listHeader = useMemo(
    () => (
      <>
        {showStoryStrips ? (
          <View style={styles.storySection}>
            <SwipeRail style={styles.storyStripRow}>
              <FlatList
                data={stripItems}
                renderItem={renderStoryItem}
                initialNumToRender={6}
                windowSize={5}
                keyExtractor={item => item.id}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.storyStripFlex}
                contentContainerStyle={styles.storiesListInner}
              />
            </SwipeRail>
          </View>
        ) : null}
        {activePage ? null : <HistoryNotice />}
      </>
    ),
    [
      activePage,
      stripItems,
      renderStoryItem,
      showStoryStrips,
      styles,
    ],
  );


  const renderFriend = useCallback(
    ({ item }: { item: HopenityFriend }) => (
      <Pressable
        style={({ pressed }) => [styles.friendRow, pressed && { backgroundColor: colorss.surface }]}
        onPress={() => openFriendChat(item)}
      >
        <Avatar uri={item.avatarUrl} name={item.name} size={48} />
        <Text style={styles.friendName} numberOfLines={1}>
          {item.name}
        </Text>
      </Pressable>
    ),
    [openFriendChat, styles.friendName, styles.friendRow, colorss.surface],
  );

  const invites = useGroupInvites();
  const chips = useMemo<HeaderChip[]>(() => TABS.filter(
    tab =>
      // A page has no friends of its own, and no message-request queue.
      !(activePage && (tab.key === 'friends' || tab.key === 'requests')),
  ).map(tab => {
    const n = tab.key === 'requests' ? pendingRequestCount + invites.length : tab.key === 'unread' ? unreadChatCount : 0;
    return {
      key: tab.key,
      label: n > 0 ? `${tab.label} · ${n}` : tab.label,
      active: tab.kind === 'filter' && activeFilter === tab.key,
      onPress: () => {
        if (tab.kind === 'route') {
          navigation.navigate(tab.key === 'booking' ? 'MyBookings' : 'MessageRequests');
          return;
        }
        setActiveFilter(tab.key);
      },
    };
  }), [activePage, pendingRequestCount, invites.length, unreadChatCount, activeFilter, navigation]);

  const chatList = useRef<FlatList<ListRow>>(null);
  const friendList = useRef<FlatList<HopenityFriend>>(null);
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(e => { scrollY.value = e.contentOffset.y; });
  const listPad = { flexGrow: 1, paddingTop: insets.top + HEADER_HEIGHT, paddingBottom: Platform.OS === 'ios' ? insets.bottom + 24 : 8 + tabBarSpace };
  // The other list starts at its top.
  const onFriends = activeFilter === 'friends';
  useEffect(() => { scrollY.value = withTiming(0, { duration: 180 }); }, [onFriends, scrollY]);
  const scrollToTop = useCallback(() => {
    chatList.current?.scrollToOffset({ offset: 0, animated: true });
    friendList.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);
  const refreshing = manualRefreshing || listLoading || (activeFilter === 'friends' && friendsLoading);

  // Elements kept as they are while the list below changes, so a new message redraws its row and nothing else.
  const topBar = useMemo(
    () => (
      <Header
        scrollY={scrollY}
        onSearch={() => navigation.navigate('Search')}
        onNewChat={() => navigation.navigate('NewChat')}
        onSwitchInbox={() => setSwitcherOpen(true)}
        switchAvatar={{
          uri: activePage ? activePage.image : profile?.avatarUrl,
          name: activePage ? activePage.name : profile?.displayName,
        }}
        chips={chips}
        onHope={() => setHopeOpen(true)}
        refreshing={refreshing}
        onWordmarkPress={scrollToTop}
      />
    ),
    [navigation, activePage, profile?.avatarUrl, profile?.displayName, chips, refreshing, scrollToTop, scrollY],
  );
  const hopeSheet = useMemo(
    () => <HopeSheet visible={hopeOpen} userId={String(userId)} onClose={() => setHopeOpen(false)} />,
    [hopeOpen, userId],
  );
  const switcher = useMemo(
    () => <PageSwitcherModal visible={switcherOpen} onClose={() => setSwitcherOpen(false)} />,
    [switcherOpen],
  );

  return (
    <View style={styles.safeArea}>
      {hopeSheet}
      <View style={styles.container}>
        {activeFilter === 'friends' ? (
          // Keys keep these two lists apart: a list may not gain or lose onViewableItemsChanged.
          <Animated.FlatList<HopenityFriend>
            onScroll={onScroll}
            scrollEventThrottle={16}
            progressViewOffset={insets.top + HEADER_HEIGHT}
            key="friends"
            ref={friendList}
            data={friends}
            renderItem={renderFriend}
            keyExtractor={item => `friend_${item.userId}`}
            contentInsetAdjustmentBehavior="never"
            ListHeaderComponent={listHeader}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={listPad}
            onEndReached={() => void loadFriends(false)}
            onEndReachedThreshold={0.4}
            refreshControl={
              <RefreshControl
                refreshing={friendsLoading && friends.length === 0}
                onRefresh={() => void loadFriends(true)}
              />
            }
            ListFooterComponent={
              friendsLoading && friends.length > 0 ? (
                <ActivityIndicator
                  style={styles.friendsFooter}
                  color={colorss.primary}
                />
              ) : undefined
            }
            ListEmptyComponent={
              friendsError ? (
                <ErrorState onRetry={() => void loadFriends(true)} />
              ) : friendsLoading || !friendsLoaded ? (
                <View style={styles.emptyState}>
                  <ActivityIndicator color={colorss.primary} accessibilityLabel="Loading" />
                </View>
              ) : (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>No friends found.</Text>
                </View>
              )
            }
          />
        ) : (
          <Animated.FlatList<ListRow>
            onScroll={onScroll}
            scrollEventThrottle={16}
            progressViewOffset={insets.top + HEADER_HEIGHT}
            key="chats"
            ref={chatList}
            data={filteredConversations}
            renderItem={renderConversation}
            keyExtractor={item => ('chithi' in item ? `chithi_${item.chithi.id}` : 'ad' in item ? `ad_${item.ad.adId}` : 'official' in item ? 'official' : String(item.id))}
            contentInsetAdjustmentBehavior="never"
            initialNumToRender={12}
            windowSize={9}
            ListHeaderComponent={listHeader}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={listPad}
            onViewableItemsChanged={onListViewable}
            viewabilityConfig={AD_VIEWABILITY}
            onEndReached={() => void loadMoreConversations()}
            onEndReachedThreshold={0.5}
            refreshControl={
              <RefreshControl
                refreshing={manualRefreshing}
                onRefresh={handleManualRefresh}
              />
            }
            ListFooterComponent={
              loadingMoreConversations ? (
                <ActivityIndicator
                  style={styles.friendsFooter}
                  color={colorss.primary}
                />
              ) : undefined
            }
            ListEmptyComponent={
              listLoading && allConversations.length === 0 ? (
                <View style={styles.emptyState}>
                  <ActivityIndicator color={colorss.primary} accessibilityLabel="Loading" />
                </View>
              ) : (
              <View style={styles.emptyState}>
                <Text style={styles.emptyText}>
                  {activeFilter === 'all'
                    ? t.no_conversations
                    : 'Nothing here yet.'}
                </Text>
              </View>
              )
            }
          />
        )}
      </View>
      {topBar}
      {switcher}
      {sp.sheets}
      <ChatMenuSheet chat={menuFor} onClose={closeMenu} navigation={navigation as any} />
    </View>
  );
};

export default HomeScreen;

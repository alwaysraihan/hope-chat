import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import VerifiedBadge from '../components/VerifiedBadge';
import { useColors } from '../hooks/useColors';
import { isChatHidden, isChatLocked, matchesSecretCode, usePrivacyVersion } from '../services/v2/chatLock';
import { formatWhen, highlightParts } from '../services/v2/interactive';
import { rankByName, snippet } from '../services/search/searchCore';
import { searchAllMessages, searchableChats, type MessageHit } from '../services/search/globalSearch';
import { readIndex } from '../services/search/searchIndexStore';
import { expiryChecker } from '../services/search/expired';
import { fetchHistoryPage } from '../services/search/history';
import { openChatAtMessage } from '../services/search/openChatAtMessage';
import { EyeOff } from 'lucide-react-native';
import {
  Animated,
  FlatList,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { ArrowLeft, SearchIcon, X } from 'lucide-react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import FastImage from '@d11/react-native-fast-image';

import { radius } from '../theme';
import { IC_PROFILE } from '../assets';
import type {
  BottomTabNavigatorParamList,
  RootStackNavigatorParamList,
} from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { normalizeChatUserId } from '../utils/chatUserId';
import { resolveLiveKitRoomName } from '../utils/livekitRoomId';
import { API_BASE_URL } from '../config/env';
import { useChats, type ConversationSummary } from '../context/ChatsContext';
import { ErrorState } from '../ui';
import { useT } from '../hooks/useT';
import { useFocusAfterTransition } from '../hooks/useFocusAfterTransition';
import { getOrCreatePeerChat } from '../services/chatService';
import {
  addToSearchHistory,
  clearSearchHistory,
  getSearchHistory,
  removeFromSearchHistory,
  type SearchHistoryEntry,
} from '../services/searchHistoryService';
import { AppColors, useAppTheme } from '../context/ThemeContext';

type Props = CompositeScreenProps<
  NativeStackScreenProps<RootStackNavigatorParamList, 'Search'>,
  BottomTabScreenProps<BottomTabNavigatorParamList, 'Home'>
>;

type UserResult = {
  user_id: string;
  name: string;
  username?: string;
  image?: string | null;
  isVerified?: boolean;
  followers_count?: number;
  isOnline?: boolean;
};

const TABS = ['All', 'People', 'Messages', 'Groups'] as const;
type Tab = (typeof TABS)[number];

// --- Skeleton ----------------------------------------------------------------

function SkeletonBox({
  width,
  height,
  borderRadius = 6,
  style,
}: {
  width: number | string;
  height: number;
  borderRadius?: number;
  style?: object;
}) {
  const opacity = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);
  const { colors } = useAppTheme();
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: colors.backgroundDeep,
        },
        { opacity },
        style,
      ]}
    />
  );
}

function SkeletonRow() {
  return (
    <View style={skStyles.row}>
      <SkeletonBox width={48} height={48} borderRadius={24} />
      <View style={{ flex: 1, gap: 8 }}>
        <SkeletonBox width="55%" height={14} />
        <SkeletonBox width="35%" height={11} />
      </View>
    </View>
  );
}

function SkeletonGridItem() {
  return (
    <View style={skStyles.gridItem}>
      <SkeletonBox width={52} height={52} borderRadius={26} />
      <SkeletonBox width={44} height={11} style={{ marginTop: 6 }} />
    </View>
  );
}

// --- API helpers -------------------------------------------------------------

async function fetchUsers(
  searchTerm: string,
  token: string | null,
  limit = 20,
  signal?: AbortSignal,
): Promise<UserResult[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (searchTerm) params.set('searchTerm', searchTerm.trim());
  const res = await fetch(
    `${API_BASE_URL}/api/v1/search/users?${params.toString()}`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal },
  );
  if (!res.ok) throw new Error(`search ${res.status}`);
  const json = await res.json();
  const results =
    json?.responseObject?.results ??
    json?.data?.users?.results ??
    json?.results ??
    [];
  return Array.isArray(results) ? results : [];
}

type ResultRow =
  | { type: 'person'; key: string; user: UserResult }
  | { type: 'group'; key: string; chat: ConversationSummary }
  | { type: 'message'; key: string; hit: MessageHit<ConversationSummary> };

/** How many older chat-list pages a search pulls in, so chats further down are findable by name. */
const CHAT_PAGES_FOR_SEARCH = 8;
/** Chats with hits that are re-read once, so unsent or deleted messages drop out. */
const CHATS_TO_REFRESH = 5;

// --- Screen -------------------------------------------------------------------

const SearchScreen: React.FC<Props> = ({ navigation }) => {
  const inputRef = useFocusAfterTransition(navigation);
  const { colors } = useAppTheme();
  const styles = stylesFunc(colors);
  const t = useT();
  const token = useAppSelector(s => s.auth.token);
  const profile = useAppSelector(selectHopenityProfile);
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);
  const { conversations, loadMoreConversations, loadingMoreConversations } = useChats();
  const localUserId =
    normalizeChatUserId(giftedChatUser?._id) ||
    normalizeChatUserId(profile?.userId) ||
    '';

  const { bottom } = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('All');
  const [history, setHistory] = useState<SearchHistoryEntry[]>(() =>
    getSearchHistory(),
  );

  // The secret code opens hidden chats; it is never sent to the search API or saved to history.
  const secretMatch = useMemo(() => matchesSecretCode(query), [query]);
  const typed = secretMatch ? '' : query.trim();
  const privacyVersion = usePrivacyVersion();
  /** Chats that may appear anywhere on this screen: hidden and locked ones never do. */
  const chats = useMemo(
    () => searchableChats(conversations, isChatHidden, isChatLocked),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversations, privacyVersion],
  );
  const hiddenPeers = useMemo(
    () => new Set(conversations.filter(c => isChatHidden(c.id) && c.peerUserId != null).map(c => normalizeChatUserId(c.peerUserId))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversations, privacyVersion],
  );

  // Server people results remember which search they answer, so a slow reply is never shown.
  const [server, setServer] = useState<{ term: string; users: UserResult[]; failed: boolean }>({ term: '', users: [], failed: false });
  const [attempt, setAttempt] = useState(0);
  const term = typed.replace(/^@+/, '');

  // Friends from accepted chats (the only people the user may want to message)
  const friends = useMemo<UserResult[]>(
    () =>
      chats
        .filter(c => !c.isGroup && !c.needsAcceptance && c.peerUserId)
        // A person can have two chats (old + new system, or personal + page):
        // list them once.
        .filter((c, i, all) => all.findIndex(o => o.peerUserId === c.peerUserId) === i)
        .map(c => ({
          user_id: c.peerUserId!,
          name: c.name,
          username: undefined,
          image: c.avatarUrl ?? null,
          isVerified: false,
          isOnline: c.isOnline,
        })),
    [chats],
  );

  // Debounced; a newer keystroke cancels the request in flight.
  useEffect(() => {
    if (!term) return;
    const abort = new AbortController();
    setServer(prev => (prev.failed ? { term: '', users: [], failed: false } : prev));
    const timer = setTimeout(() => {
      fetchUsers(term, token, 30, abort.signal)
        .then(users => {
          if (!abort.signal.aborted) setServer({ term, users, failed: false });
        })
        .catch(() => {
          if (!abort.signal.aborted) setServer({ term, users: [], failed: true });
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [term, token, attempt]);

  // Name search covers more than the first page of the chat list.
  const morePages = useRef(0);
  useEffect(() => {
    if (!typed || loadingMoreConversations || morePages.current >= CHAT_PAGES_FOR_SEARCH) return;
    morePages.current += 1;
    void loadMoreConversations();
  }, [typed, loadingMoreConversations, loadMoreConversations]);

  const people = useMemo(() => {
    if (!term) return [];
    const mine = rankByName(friends, term, u => u.name);
    const known = new Set(mine.map(u => normalizeChatUserId(u.user_id)));
    const others = (server.term === term ? server.users : []).filter(u => {
      const id = normalizeChatUserId(u.user_id);
      return !known.has(id) && !hiddenPeers.has(id);
    });
    return [...mine, ...others];
  }, [term, friends, server, hiddenPeers]);

  const groups = useMemo(
    () => (typed ? rankByName(chats.filter(c => c.isGroup), typed, c => c.name) : []),
    [chats, typed],
  );

  // Message text is matched on this phone (end-to-end encrypted), slightly after typing stops.
  const [messageQuery, setMessageQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setMessageQuery(typed), 180);
    return () => clearTimeout(timer);
  }, [typed]);
  const [indexVersion, setIndexVersion] = useState(0);
  const messageHits = useMemo(
    () => searchAllMessages(chats, messageQuery, readIndex, expiryChecker()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chats, messageQuery, indexVersion],
  );

  const refreshed = useRef(new Set<string>());
  useEffect(() => {
    if (!token) return;
    const stale = [...new Set(messageHits.map(h => h.chat))]
      .slice(0, CHATS_TO_REFRESH)
      .filter(c => !refreshed.current.has(String(c.id)));
    for (const c of stale) {
      refreshed.current.add(String(c.id));
      fetchHistoryPage({
        chatId: String(c.id),
        token,
        isGroup: !!c.isGroup,
        useV2: !!c.isGroup || !c.isV1Chat,
        me: localUserId,
        peerUserId: c.peerUserId,
        names: c.groupMemberNames,
        myName: 'You',
      })
        .then(() => setIndexVersion(v => v + 1))
        .catch(() => undefined);
    }
  }, [messageHits, token, localUserId]);

  const openChat = useCallback(
    async (user: UserResult | SearchHistoryEntry) => {
      const peerId = String(
        (user as SearchHistoryEntry).userId ?? (user as UserResult).user_id,
      );

      // Persist to history
      addToSearchHistory({
        userId: peerId,
        name: user.name,
        username: (user as UserResult).username ?? null,
        image: user.image ?? null,
      });
      setHistory(getSearchHistory());

      const existing = conversations.find(
        c =>
          !c.isGroup &&
          c.peerUserId != null &&
          normalizeChatUserId(c.peerUserId) === normalizeChatUserId(peerId),
      );

      let conversationId: string;
      if (existing) {
        conversationId = String(existing.id);
      } else {
        const realId = token ? await getOrCreatePeerChat(peerId, token) : null;
        conversationId = realId ?? peerId;
      }

      const liveKitRoom = resolveLiveKitRoomName({
        conversationId,
        peerUserId: peerId,
        localUserId,
      });

      navigation.navigate('Inbox', {
        conversationId,
        displayName: user.name,
        avatarUrl: user.image ?? null,
        liveKitRoom,
        seedConversation: existing ?? {
          id: conversationId,
          name: user.name,
          avatarUrl: user.image ?? null,
          peerUserId: peerId,
          isGroup: false,
          needsAcceptance: false,
          preview: '',
          time: '',
          unreadCount: 0,
          messages: [],
        },
      });
    },
    [navigation, localUserId, conversations, token],
  );

  const handleRemoveHistory = useCallback((userId: string) => {
    removeFromSearchHistory(userId);
    setHistory(getSearchHistory());
  }, []);

  const handleClearHistory = useCallback(() => {
    clearSearchHistory();
    setHistory([]);
  }, []);

  const renderUser = useCallback(
    ({ item }: { item: UserResult }) => (
      <TouchableOpacity
        style={styles.userRow}
        activeOpacity={0.75}
        onPress={() => openChat(item)}
      >
        <View style={styles.avatarWrap}>
          <FastImage
            source={item.image ? { uri: item.image } : IC_PROFILE}
            style={styles.avatar}
          />
          {item.isOnline && <View style={styles.onlineDot} />}
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[styles.userName, { flexShrink: 1 }]} numberOfLines={1}>
              {item.name}
            </Text>
            {item.isVerified ? <VerifiedBadge size={14} /> : null}
          </View>
          {item.username ? (
            <Text style={styles.userSub} numberOfLines={1}>
              @{item.username}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    ),
    [openChat],
  );

  const openMessage = useCallback(
    ({ chat, message }: MessageHit<ConversationSummary>) => {
      openChatAtMessage(navigation, String(chat.id), message.id, {
        displayName: chat.name,
        avatarUrl: chat.avatarUrl ?? null,
        seedConversation: chat,
      });
    },
    [navigation],
  );

  const openGroup = useCallback(
    (chat: ConversationSummary) => {
      navigation.navigate('Inbox', {
        conversationId: String(chat.id),
        displayName: chat.name,
        avatarUrl: chat.avatarUrl ?? null,
        seedConversation: chat,
      });
    },
    [navigation],
  );

  const sections: { key: string; title: string; data: ResultRow[] }[] = [];
  if (activeTab === 'All' || activeTab === 'People') {
    sections.push({ key: 'people', title: t.section_people, data: (activeTab === 'All' ? people.slice(0, 6) : people).map(user => ({ type: 'person', key: `p${user.user_id}`, user })) });
  }
  if (activeTab === 'All' || activeTab === 'Groups') {
    sections.push({ key: 'groups', title: t.tab_groups, data: groups.map(chat => ({ type: 'group', key: `g${chat.id}`, chat })) });
  }
  if (activeTab === 'All' || activeTab === 'Messages') {
    sections.push({ key: 'messages', title: t.section_messages, data: messageHits.map(hit => ({ type: 'message', key: `m${hit.chat.id}:${hit.message.id}`, hit })) });
  }
  const shownSections = sections.filter(sec => sec.data.length > 0);
  const peopleFailed = server.term === term && server.failed;
  const waiting = messageQuery !== typed || (!!term && server.term !== term);
  const wantsPeople = activeTab === 'All' || activeTab === 'People';
  const wantsMessages = activeTab === 'All' || activeTab === 'Messages';

  const renderRow = ({ item }: { item: ResultRow }) => {
    if (item.type === 'person') return renderUser({ item: item.user });
    const chat = item.type === 'group' ? item.chat : item.hit.chat;
    return (
      <TouchableOpacity
        style={styles.userRow}
        activeOpacity={0.75}
        onPress={() => (item.type === 'group' ? openGroup(item.chat) : openMessage(item.hit))}
      >
        <FastImage source={chat.avatarUrl ? { uri: chat.avatarUrl } : IC_PROFILE} style={styles.avatar} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[styles.userName, { flexShrink: 1 }]} numberOfLines={1}>{chat.name}</Text>
            {item.type === 'message' ? <Text style={styles.userSub}>{formatWhen(item.hit.message.at)}</Text> : null}
          </View>
          {item.type === 'message' ? (
            <Text style={styles.userSub} numberOfLines={2}>
              {item.hit.message.sender && item.hit.message.sender !== chat.name ? `${item.hit.message.sender}: ` : ''}
              {highlightParts(snippet(item.hit.message.text, messageQuery), messageQuery).map((part, i) => (
                <Text key={i} style={part.match ? { color: colors.primary, fontWeight: '700' } : undefined}>{part.text}</Text>
              ))}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  // -- Search results view --
  if (query.trim()) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <Header
          inputRef={inputRef}
          query={query}
          onChangeQuery={setQuery}
          onBack={() => navigation.goBack()}
        />

        <View style={styles.tabRow}>
          {TABS.map(tab => {
            const tabLabel =
              tab === 'All'
                ? t.tab_all
                : tab === 'People'
                ? t.tab_people
                : tab === 'Messages'
                ? t.tab_messages_label
                : t.tab_groups;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setActiveTab(tab)}
                style={[styles.tab, activeTab === tab && styles.tabActive]}
              >
                <Text
                  style={[
                    styles.tabText,
                    activeTab === tab && styles.tabTextActive,
                  ]}
                >
                  {tabLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {secretMatch ? (
          <TouchableOpacity
            style={styles.userRow}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Open hidden chats"
            onPress={() => navigation.navigate('HiddenChats')}
          >
            <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryTint }}>
              <EyeOff size={20} color={colors.primaryStrong} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>Open hidden chats</Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary }}>Matches your secret code. Only you see this row.</Text>
            </View>
          </TouchableOpacity>
        ) : shownSections.length === 0 && waiting ? (
          <View style={styles.listPad}>
            {[...Array(8)].map((_, i) => (
              <SkeletonRow key={i} />
            ))}
          </View>
        ) : shownSections.length === 0 && peopleFailed && wantsPeople ? (
          <ErrorState onRetry={() => setAttempt(n => n + 1)} />
        ) : shownSections.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {t.no_results} "{query}"
            </Text>
            {wantsMessages ? <Text style={styles.userSub}>{t.search_on_phone_hint}</Text> : null}
          </View>
        ) : (
          <SectionList
            sections={shownSections}
            keyExtractor={row => row.key}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            stickySectionHeadersEnabled={false}
            initialNumToRender={12}
            contentContainerStyle={[styles.listPad, { paddingBottom: bottom + 20 }]}
            renderSectionHeader={({ section }) => <Text style={[styles.sectionTitle, { marginTop: 10 }]}>{section.title}</Text>}
            renderItem={renderRow}
            ListFooterComponent={
              <View style={{ paddingTop: 12, gap: 8 }}>
                {peopleFailed && wantsPeople ? (
                  <TouchableOpacity onPress={() => setAttempt(n => n + 1)} accessibilityRole="button">
                    <Text style={styles.editText}>{t.try_again}</Text>
                  </TouchableOpacity>
                ) : null}
                {wantsMessages ? <Text style={styles.userSub}>{t.search_on_phone_hint}</Text> : null}
              </View>
            }
          />
        )}
      </SafeAreaView>
    );
  }

  // -- Default / home view --
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <Header
        inputRef={inputRef}
        query={query}
        onChangeQuery={setQuery}
        onBack={() => navigation.goBack()}
      />

      <FlatList
        data={[]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.listPad, { paddingBottom: bottom + 20 }]}
        ListHeaderComponent={
          <>
            {/* -- Recent Searches -- */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{t.recent_searches}</Text>
                <TouchableOpacity
                  onPress={() => navigation.navigate('EditSearchHistory')}
                >
                  <Text style={styles.editText}>{t.edit}</Text>
                </TouchableOpacity>
              </View>

              {history.length === 0 ? (
                <Text style={styles.emptySection}>No recent searches.</Text>
              ) : (
                <View style={styles.recentGrid}>
                  {history.filter(h => !hiddenPeers.has(normalizeChatUserId(h.userId))).slice(0, 10).map(entry => (
                    <View key={entry.userId} style={styles.recentItemWrap}>
                      <TouchableOpacity
                        style={styles.recentItem}
                        onPress={() => openChat(entry)}
                      >
                        <View style={styles.avatarWrap}>
                          <FastImage
                            source={
                              entry.image ? { uri: entry.image } : IC_PROFILE
                            }
                            style={styles.recentAvatar}
                          />
                        </View>
                        <Text style={styles.recentName} numberOfLines={1}>
                          {entry.name.split(' ')[0]}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.removeBtn}
                        onPress={() => handleRemoveHistory(entry.userId)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <X size={11} color={colors.textSecondary} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              {history.length > 0 && (
                <TouchableOpacity
                  onPress={handleClearHistory}
                  style={styles.clearBtn}
                >
                  <Text style={styles.clearText}>Clear all</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* -- Suggested (friends / accepted chats) -- */}
            <Text style={styles.sectionTitle}>{t.suggested}</Text>
            <Text style={styles.sectionSub}>People you chat with</Text>

            {friends.length === 0 ? (
              <Text style={styles.emptySection}>
                Start a conversation to see suggestions.
              </Text>
            ) : (
              friends.map(user => (
                <TouchableOpacity
                  key={user.user_id}
                  style={styles.userRow}
                  activeOpacity={0.75}
                  onPress={() => openChat(user)}
                >
                  <View style={styles.avatarWrap}>
                    <FastImage
                      source={user.image ? { uri: user.image } : IC_PROFILE}
                      style={styles.avatar}
                    />
                    {user.isOnline && <View style={styles.onlineDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.userName} numberOfLines={1}>
                      {user.name}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </>
        }
        renderItem={() => null}
      />
    </SafeAreaView>
  );
};

// --- Header sub-component -----------------------------------------------------

function Header({
  inputRef,
  query,
  onChangeQuery,
  onBack,
}: {
  inputRef: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  query: string;
  onChangeQuery: (v: string) => void;
  onBack: () => void;
}) {
  const t = useT();
  const { colors } = useAppTheme();
  const styles = stylesFunc(colors);
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={onBack} style={styles.backBtn}>
        <ArrowLeft color={colors.textPrimary} />
      </TouchableOpacity>
      <View style={styles.searchBox}>
        <SearchIcon size={18} color={colors.textSecondary} />
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder={t.search_messages_people}
          placeholderTextColor={colors.textSecondary}
          value={query}
          onChangeText={onChangeQuery}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
        />
        {query.length > 0 && (
          <TouchableOpacity
            onPress={() => onChangeQuery('')}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <X size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default SearchScreen;

// --- Styles -------------------------------------------------------------------

const stylesFunc = (colorss: AppColors) => {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colorss.background, paddingTop: 10 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: 0.5,
      borderBottomColor: colorss.hairline,
      paddingHorizontal: 10,
      paddingBottom: 6,
      gap: 8,
    },
    backBtn: {
      width: 40,
      height: 40,
      justifyContent: 'center',
      alignItems: 'center',
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colorss.surface,
      flex: 1,
      height: 40,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      gap: 8,
    },
    input: { flex: 1, fontSize: 15.5, color: colorss.textPrimary, padding: 0 },
    tabRow: {
      flexDirection: 'row',
      paddingHorizontal: 10,
      paddingTop: 12,
      paddingBottom: 4,
      gap: 6,
    },
    tab: { borderRadius: 17, height: 34, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: colorss.surface },
    tabActive: { backgroundColor: colorss.textPrimary },
    tabText: { fontSize: 14, fontWeight: '600', color: colorss.textPrimary },
    tabTextActive: { color: colorss.white, fontWeight: '600' },
    listPad: { paddingHorizontal: 14, paddingTop: 10 },
    section: { marginVertical: 16 },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    sectionTitle: {
      fontSize: 13,
      color: colorss.textSecondary,
      fontWeight: '600',
      textTransform: 'uppercase',
      letterSpacing: 0.3,
    },
    sectionSub: {
      fontSize: 12,
      color: colorss.placeholder,
      marginTop: 2,
      marginBottom: 8,
    },
    editText: { fontSize: 13, color: colorss.primary, fontWeight: '600' },
    emptySection: {
      fontSize: 13,
      color: colorss.placeholder,
      marginBottom: 12,
    },
    recentGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    recentItemWrap: { width: '17%', alignItems: 'center' },
    recentItem: { alignItems: 'center' },
    recentAvatar: { width: 52, height: 52, borderRadius: 26 },
    recentName: {
      fontSize: 12,
      color: colorss.textPrimary,
      marginTop: 4,
      textAlign: 'center',
    },
    removeBtn: {
      position: 'absolute',
      top: -4,
      right: -4,
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: colorss.surface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    clearBtn: { alignSelf: 'flex-end', marginTop: 8, padding: 4 },
    clearText: { fontSize: 13, color: colorss.primary },
    avatarWrap: { position: 'relative' },
    avatar: { width: 48, height: 48, borderRadius: 24 },
    onlineDot: {
      position: 'absolute',
      bottom: 1,
      right: 1,
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: colorss.success,
      borderWidth: 2,
      borderColor: colorss.background,
    },
    userRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 8,
    },
    userName: { fontSize: 15.5, fontWeight: '600', color: colorss.textPrimary },
    userSub: { fontSize: 13, color: colorss.textSecondary, marginTop: 2 },
    empty: { flex: 1, alignItems: 'center', paddingTop: 60 },
    emptyText: { color: colorss.textSecondary, fontSize: 15 },
  });
};

const skStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  gridItem: { width: '17%', alignItems: 'center' },
});

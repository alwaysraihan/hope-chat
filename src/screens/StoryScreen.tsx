import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Dimensions,
  ListRenderItem,
  RefreshControl,
  DeviceEventEmitter,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { Camera, Plus } from 'lucide-react-native';
import type { StoryOrigin } from '../components/home/StoryItem';
import { EmptyState, ErrorState, LargeTitleHeader } from '../ui';
import FastImage from '@d11/react-native-fast-image';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useChats, type ConversationSummary } from '../context/ChatsContext';
import { isDmEligibleForStoryStrips } from '../services/story/storyStripEligibility';
import { resolveLiveKitRoomName } from '../utils/livekitRoomId';
import { normalizeChatUserId } from '../utils/chatUserId';
import { setStoryFeedRings, type StoryRing } from '../data/storyFeedCache';
import { storyRingsFromConversations } from '../services/story/buildStoryRings';
import { fetchStoryFeedOrThrow } from '../services/story/storyApi';
import { STORY_DELETED_EVENT, STORY_POSTED_EVENT } from '../services/story/storyEvents';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import {
  selectActivePage,
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import {
  readStoryFeedCache,
  writeStoryFeedCache,
} from '../services/offlineCache';
import { useT } from '../hooks/useT';
import { AppColors, useAppTheme } from '../context/ThemeContext';
import { useTabBarSpace } from '../components/CustomTabBar';

const { width } = Dimensions.get('window');
const GAP = 10;
const PAD = 16;
// Portrait cards in one horizontal row, ~3.3 visible so the row reads as scrollable.
const TILE = Math.floor((width - 28 - GAP) / 2);
const TILE_H = 250;
const RING = ['#F72585', '#D946A8', '#F59E0B'];
const RING_SEEN = ['#BDBDBD', '#D1D1D1', '#BDBDBD'];

/** "Active now", "Active 5m ago", "Active 2h ago", or nothing when older than a day. */
function activeLabel(c: ConversationSummary): string {
  if (c.isOnline) return 'Active now';
  const t = c.lastSeenAt ? new Date(c.lastSeenAt).getTime() : NaN;
  if (!Number.isFinite(t)) return '';
  const min = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (min < 60) return `Active ${min}m ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `Active ${h}h ago` : '';
}

/**
 * Grid cover for a ring: the first slide that can actually be drawn as an
 * image. Video slides expose the poster via `thumbUri`. A leading 'text'
 * slide has no image at all — callers must check `firstTextSlide` instead
 * of treating an empty cover here as "nothing to show".
 */
function coverUriFor(ring: StoryRing): string {
  for (const slide of ring.slides) {
    if (slide.type === 'text') return '';
    if (slide.type === 'video') {
      if (slide.thumbUri) return slide.thumbUri;
      continue;
    }
    if (slide.uri) return slide.uri;
  }
  // Nothing renderable — fall back to the first video poster-less slide's uri
  // so at least FastImage can try (some CDNs serve a frame for mp4 URLs).
  return ring.slides[0]?.thumbUri ?? '';
}

/** The ring's first slide, when it's a text story — drives the colored-card cover. */
function firstTextSlide(ring: StoryRing): { text: string; backgroundColor: string } | null {
  const s = ring.slides[0];
  if (!s || s.type !== 'text') return null;
  return { text: s.text ?? '', backgroundColor: s.backgroundColor ?? '#0084FF' };
}

type Tile = {
  id: string;
  name: string;
  avatar?: string | null;
  cover: string;
  textContent?: string;
  textBg?: string;
  isAdd?: boolean;
  isMine?: boolean;
  seen?: boolean;
  ringIndex: number;
};

const NO_RINGS: StoryRing[] = [];

type PersonRowProps = {
  person: ConversationSummary;
  label: string;
  styles: ReturnType<typeof stylesFunc>;
  dotBorder: string;
  onOpen: (c: ConversationSummary) => void;
};

/** One person under the stories. Redrawn only when what it shows changes, not on every message. */
const PersonRow = React.memo(
  function PersonRow({ person, label, styles, dotBorder, onOpen }: PersonRowProps) {
    return (
      <TouchableOpacity style={styles.person} onPress={() => onOpen(person)} activeOpacity={0.7} accessibilityLabel={`Chat with ${person.name}`}>
        <View>
          {person.avatarUrl ? (
            <FastImage source={{ uri: person.avatarUrl }} style={styles.personImg} />
          ) : (
            <View style={[styles.personImg, styles.avatarFall]}>
              <Text style={styles.avatarChr}>{(person.name || '?').charAt(0).toUpperCase()}</Text>
            </View>
          )}
          {person.isOnline ? <View style={[styles.personDot, { borderColor: dotBorder }]} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.personName} numberOfLines={1}>{person.name}</Text>
          {label ? <Text style={[styles.personSub, person.isOnline && { color: '#22C55E' }]}>{label}</Text> : null}
        </View>
      </TouchableOpacity>
    );
  },
  (a, b) =>
    // Everything shown, and everything opening the chat uses.
    a.person.id === b.person.id &&
    a.person.name === b.person.name &&
    a.person.avatarUrl === b.person.avatarUrl &&
    a.person.isOnline === b.person.isOnline &&
    a.person.peerUserId === b.person.peerUserId &&
    a.label === b.label &&
    a.styles === b.styles &&
    a.dotBorder === b.dotBorder &&
    a.onOpen === b.onOpen,
);

/** The header's way straight into the live camera. */
function CameraButton({ isDark, label, onPress }: { isDark: boolean; label: string; onPress: () => void }) {
  // Opaque, so the glyph's outline and lens can be cut out in the button's own colour.
  const soft = isDark ? '#3A1F2C' : '#FFE4EF';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: soft,
        opacity: pressed ? 0.75 : 1,
        transform: [{ scale: pressed ? 0.92 : 1 }],
      })}
    >
      <Camera size={27} color={soft} fill="#FF4E8C" strokeWidth={1.6} />
    </Pressable>
  );
}

const StoriesScreen = () => {
  const t = useT();
  const tabBarSpace = useTabBarSpace();
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => stylesFunc(colors), [colors]);
  const navigation = useNavigation();
  const { conversations } = useChats();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const activePage = useAppSelector(selectActivePage);
  const myAvatar = activePage?.image ?? profile?.avatarUrl ?? null;
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);
  const userId = profile?.userId ?? 'me';
  const stackNav = navigation.getParent() as
    | NativeStackNavigationProp<RootStackNavigatorParamList>
    | undefined;

  const [apiRings, setApiRings] = useState<StoryRing[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [feedState, setFeedState] = useState<'loading' | 'ok' | 'error'>('loading');
  const cacheLoaded = useRef(false);

  // Restore persisted rings before the network request completes
  useEffect(() => {
    if (cacheLoaded.current || userId === 'me') return;
    cacheLoaded.current = true;
    const cached = readStoryFeedCache(userId);
    if (cached && cached.length > 0) setApiRings(cached);
  }, [userId]);

  const loadStories = useCallback(async () => {
    try {
      const fetched = await fetchStoryFeedOrThrow(token);
      setFeedState('ok');
      if (fetched.length > 0) {
        setApiRings(fetched);
        writeStoryFeedCache(userId, fetched);
      }
    } catch {
      // Keep whatever is already shown; an empty feed with a failed load shows an error, never "No stories yet".
      setFeedState('error');
    }
  }, [token, userId]);

  // The spinner is for a pull only: on every return to this tab it pushed the whole grid down.
  const pullToRefresh = useCallback(() => {
    setRefreshing(true);
    void loadStories().finally(() => setRefreshing(false));
  }, [loadStories]);

  // A story deleted from the viewer only updated the viewer's own local
  // cache — this screen keeps an independent copy of the feed, so without
  // this the grid kept showing the deleted story until the next focus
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

  useEffect(() => {
    loadStories();
  }, [loadStories]);

  // Re-fetch when the screen gains focus so a freshly created story appears
  // immediately after the user navigates back from CreateStory.
  useFocusEffect(
    useCallback(() => {
      loadStories().catch(() => {});
    }, [loadStories]),
  );

  // A ring is "mine" when it was authored by whichever identity is active:
  // the selected page in page mode, otherwise the personal account.
  const isMyRing = useCallback(
    (r: StoryRing) => {
      if (activePage) {
        if (!r.isPage) return false;
        const pageId = String(activePage.id);
        return r.authorId === pageId || r.authorPublicId === pageId;
      }
      if (r.isPage) return false;
      // profile.userId isn't guaranteed to land in the same id space the
      // story API compares against (numeric DB id vs public user_id) —
      // giftedChatUser._id is the identity the rest of the app trusts for
      // "is this me" checks (see HomeScreen.tsx's isMyRing), so check both.
      const mine = new Set(
        [giftedChatUser?._id, userId].filter(Boolean).map(String),
      );
      return mine.has(String(r.authorId ?? '')) || mine.has(String(r.authorPublicId ?? ''));
    },
    [activePage, userId, giftedChatUser?._id],
  );

  // Prefer real API rings; fall back to conversation-derived placeholder rings. With real ones the chat
  // list is not used here, so a new message must not rebuild every story card.
  const hasApiRings = apiRings.length > 0;
  const convRings = useMemo(
    () => (hasApiRings ? NO_RINGS : storyRingsFromConversations(conversations)),
    [hasApiRings, conversations],
  );
  const { rings, tiles } = useMemo(() => {
    const source: StoryRing[] = apiRings.length > 0 ? apiRings : convRings;
    // Own story first so a freshly posted one is never buried mid-grid.
    const others = source.filter(r => !isMyRing(r));
    const seenAll = (r: StoryRing) => r.slides.every(sl => sl.isViewed);
    // Own story first, then stories you haven't watched, then the rest.
    const ringsList = [
      ...source.filter(isMyRing),
      ...others.filter(r => !seenAll(r)),
      ...others.filter(seenAll),
    ];
    const list: Tile[] = [];
    list.push({
      id: '__add',
      name: t.add_story,
      cover: '',
      isAdd: true,
      ringIndex: 0,
    });
    ringsList.forEach((r, idx) => {
      const textSlide = firstTextSlide(r);
      list.push({
        id: r.id,
        name: isMyRing(r) ? 'Your story' : r.name,
        avatar: r.avatarUri,
        cover: coverUriFor(r),
        textContent: textSlide?.text,
        textBg: textSlide?.backgroundColor,
        isMine: isMyRing(r),
        seen: r.slides.every(sl => sl.isViewed),
        ringIndex: idx,
      });
    });
    return { rings: ringsList, tiles: list };
  }, [convRings, apiRings, t.add_story, isMyRing]);

  const onTile = useCallback(
    (tile: Tile, origin?: StoryOrigin) => {
      if (tile.isAdd) {
        stackNav?.navigate('CreateStory');
        return;
      }
      if (rings.length === 0 || !stackNav) return;
      setStoryFeedRings(rings);
      stackNav.navigate('StoryViewer', {
        ringIndex: Math.min(tile.ringIndex, rings.length - 1),
        origin,
      });
    },
    [rings, stackNav],
  );

  // The viewer opens out of the tapped card, so it needs to know where that is.
  const tileRefs = useRef(new Map<string, React.ComponentRef<typeof View>>());
  const openTile = (tile: Tile) => {
    const el = tileRefs.current.get(tile.id);
    if (!el) return onTile(tile);
    el.measureInWindow((x, y, width, height) => onTile(tile, width > 0 ? { x, y, width, height } : undefined));
  };

  const renderTile: ListRenderItem<Tile> = ({ item }) => {
    if (item.isAdd) {
      return (
        <TouchableOpacity
          style={styles.tile}
          onPress={() => onTile(item)}
          activeOpacity={0.9}
          accessibilityLabel="Create story with Hopenity"
        >
          <View style={{ height: '68%' }}>
            {myAvatar ? (
              <FastImage source={{ uri: myAvatar }} style={StyleSheet.absoluteFill} resizeMode={FastImage.resizeMode.cover} />
            ) : (
              <LinearGradient colors={['#A855F7', '#7C3AED', '#5B21B6']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
            )}
          </View>
          <View style={[styles.addCenter, { top: '68%', bottom: undefined, height: 0 }]} pointerEvents="none">
            <View style={[styles.plusCircle, { backgroundColor: colors.primary, borderColor: colors.surface, borderWidth: 4 }]}>
              <Plus size={22} color="#fff" strokeWidth={2.6} />
            </View>
          </View>
          <View style={[styles.footer, { alignItems: 'center' }]} pointerEvents="none">
            <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14.5 }} numberOfLines={1}>
              {item.name}
            </Text>
          </View>
        </TouchableOpacity>
      );
    }

    const initial = (item.name || '?').trim().charAt(0).toUpperCase();

    return (
      <TouchableOpacity
        ref={el => {
          if (el) tileRefs.current.set(item.id, el);
          else tileRefs.current.delete(item.id);
        }}
        style={styles.tile}
        onPress={() => openTile(item)}
        activeOpacity={0.9}
        accessibilityLabel={`Story ${item.name}`}
      >
        {item.cover ? (
          <FastImage
            source={{ uri: item.cover }}
            style={styles.cover}
            resizeMode={FastImage.resizeMode.cover}
          />
        ) : item.textContent != null ? (
          <View
            style={[
              styles.cover,
              styles.coverText,
              { backgroundColor: item.textBg || '#0084FF' },
            ]}
          >
            <Text style={styles.coverTextContent} numberOfLines={6}>
              {item.textContent || 'Text story'}
            </Text>
          </View>
        ) : (
          <View style={[styles.cover, styles.coverFall]}>
            <Text style={styles.coverChr}>{initial}</Text>
          </View>
        )}

        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.82)']}
          locations={[0, 0.45, 1]}
          style={styles.scrim}
          pointerEvents="none"
        />

        <View style={styles.footer}>
          <LinearGradient
            colors={item.seen ? RING_SEEN : RING}
            start={{ x: 0, y: 1 }}
            end={{ x: 1, y: 0 }}
            style={styles.avatarRing}
          >
            {item.avatar ? (
              <FastImage
                source={{ uri: item.avatar }}
                style={styles.avatarImg}
              />
            ) : (
              <View style={[styles.avatarImg, styles.avatarFall]}>
                <Text style={styles.avatarChr}>{initial}</Text>
              </View>
            )}
          </LinearGradient>
          <Text style={styles.caption} numberOfLines={1}>
            {item.name}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  // People: everyone you chat with one-to-one, active first, then most recent.
  const localUserId = normalizeChatUserId(giftedChatUser?._id) || normalizeChatUserId(profile?.userId) || '';
  const people = useMemo(() => {
    const seenAt = (c: ConversationSummary) => {
      const t2 = c.lastSeenAt ? new Date(c.lastSeenAt).getTime() : 0;
      return Math.max(Number.isFinite(t2) ? t2 : 0, c.sortAt ?? 0);
    };
    return conversations
      .filter(c => !c.isGroup && isDmEligibleForStoryStrips(c))
      .sort((a, b) => Number(!!b.isOnline) - Number(!!a.isOnline) || seenAt(b) - seenAt(a));
  }, [conversations]);
  const activeCount = useMemo(() => people.filter(p => p.isOnline).length, [people]);

  const openChat = useCallback(
    (c: ConversationSummary) =>
      stackNav?.navigate('Inbox', {
        conversationId: c.id,
        displayName: c.name,
        avatarUrl: c.avatarUrl ?? undefined,
        liveKitRoom: resolveLiveKitRoomName({ conversationId: c.id, peerUserId: c.peerUserId, localUserId, isGroup: false }),
      }),
    [stackNav, localUserId],
  );

  const renderPerson: ListRenderItem<ConversationSummary> = useCallback(
    ({ item }) => (
      <PersonRow person={item} label={activeLabel(item)} styles={styles} dotBorder={colors.background} onOpen={openChat} />
    ),
    [styles, colors.background, openChat],
  );

  const hasRealStories = apiRings.length > 0;
  const storiesNote =
    feedState === 'error' && !hasRealStories ? (
      <ErrorState onRetry={() => void loadStories()} />
    ) : feedState === 'loading' && !hasRealStories ? (
      <ActivityIndicator style={{ marginVertical: 24 }} color={colors.primary} />
    ) : feedState === 'ok' && !hasRealStories ? (
      <EmptyState title="No stories yet" body="When your friends share stories, they show up here." />
    ) : null;

  const grid = useMemo(
    () => (
      <View style={styles.grid}>
        {tiles.map(tl => (
          <React.Fragment key={tl.id}>{renderTile({ item: tl, index: 0, separators: null as any })}</React.Fragment>
        ))}
      </View>
    ),
    // renderTile only uses these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tiles, styles, colors, myAvatar, onTile],
  );

  const header = (
    <View>
      {grid}
      {people.length > 0 ? storiesNote : null}
      <Text style={styles.section}>{activeCount > 0 ? `Active now (${activeCount})` : 'Your people'}</Text>
    </View>
  );

  return (
    <View style={styles.safe}>
      <LargeTitleHeader
        title={t.stories_title}
        right={<CameraButton isDark={isDark} label={t.story_camera} onPress={() => stackNav?.navigate('CreateStory')} />}
      />
      <FlatList
        data={people}
        keyExtractor={c => c.id}
        renderItem={renderPerson}
        ListHeaderComponent={header}
        ListEmptyComponent={storiesNote ?? undefined}
        contentContainerStyle={{ paddingBottom: 24 + tabBarSpace }}
        contentInsetAdjustmentBehavior="automatic"
        initialNumToRender={14}
        windowSize={9}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={pullToRefresh}
            tintColor={colors.primary}
          />
        }
      />
    </View>
  );
};

export default StoriesScreen;

const stylesFunc = (colorss: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colorss.white },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: 14, paddingTop: 12 },
    head: {
      paddingHorizontal: PAD,
      paddingTop: 4,
      paddingBottom: 10,
    },
    title: {
      fontSize: 28,
      fontWeight: '800',
      color: colorss.textPrimary,
      letterSpacing: -0.5,
    },
    sub: {
      marginTop: 2,
      color: colorss.textSecondary,
      fontSize: 13,
    },
    section: {
      fontSize: 15,
      fontWeight: '700',
      color: colorss.textPrimary,
      paddingHorizontal: PAD,
      paddingTop: 20,
      paddingBottom: 6,
    },
    person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: PAD, paddingVertical: 8 },
    personImg: { width: 50, height: 50, borderRadius: 25 },
    personDot: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 15,
      height: 15,
      borderRadius: 8,
      backgroundColor: '#22C55E',
      borderWidth: 2.5,
    },
    personName: { fontSize: 15.5, fontWeight: '600', color: colorss.textPrimary },
    personSub: { fontSize: 12.5, color: colorss.textSecondary, marginTop: 1 },
    tile: {
      width: TILE,
      height: TILE_H,
      borderRadius: 22,
      overflow: 'hidden',
      backgroundColor: colorss.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colorss.border,
      elevation: 2,
      shadowColor: '#000',
      shadowOpacity: 0.12,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
    },
    addCenter: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plusCircle: {
      width: 52,
      height: 52,
      borderRadius: 26,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.45)',
    },
    cover: {
      ...StyleSheet.absoluteFill,
    },
    coverFall: {
      backgroundColor: colorss.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    coverChr: {
      color: '#fff',
      fontSize: 48,
      fontWeight: '800',
      opacity: 0.85,
    },
    coverText: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
    },
    coverTextContent: {
      color: '#fff',
      fontSize: 15,
      fontWeight: '700',
      textAlign: 'center',
    },
    scrim: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: '58%',
    },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 10,
      paddingBottom: 10,
      gap: 6,
    },
    avatarRing: {
      alignSelf: 'flex-start',
      borderRadius: 20,
      padding: 2.5,
    },
    avatarImg: {
      width: 32,
      height: 32,
      borderRadius: 16,
    },
    avatarFall: {
      backgroundColor: colorss.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarChr: {
      fontWeight: '800',
      color: '#fff',
      fontSize: 13,
    },
    caption: {
      color: '#fff',
      fontWeight: '700',
      fontSize: 13,
      textShadowColor: 'rgba(0,0,0,0.6)',
      textShadowRadius: 4,
      textShadowOffset: { width: 0, height: 1 },
    },
  });

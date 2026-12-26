/**
 * Ported from Hopenity Home/Story/src/components/StoryComponent: the full-screen story viewer (progress bars, header,
 * tap / hold / swipe, reply bar, reactions, insights sheet, interactive stickers, music, delete).
 *
 * Left out on purpose: sponsored stories (SponsoredStoryView) and shared Flick posts (FlickTheMomentPost).
 * HopeChat's own data flow is plugged in through props (see StoryViewerScreen): which groups are mine, who I may
 * reply to, what tapping a person does, and how a delete is carried out.
 */
import FastImage from '@d11/react-native-fast-image';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  BackHandler,
  Dimensions,
  Image,
  Keyboard,
  type LayoutRectangle,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import AnimatedRN, {
  cancelAnimation,
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { VideoRef } from 'react-native-video';
import {
  DEMO_PROFILE_PIC1,
  GIF_ANGRY_REACT,
  GIF_CARE_REACT,
  GIF_CRYING_REACT,
  GIF_LAUGHING_REACT,
  GIF_LOVE_REACT,
  GIF_VICTORY_REACT,
  GIF_WOW_REACT,
} from '../../../assets/story';
import VerifiedBadge from '../../VerifiedBadge';
import { markStoryViewed, reactToStory } from '../../../services/story/storyInteractions';
import {
  fetchStoryReactionsList,
  fetchStoryViewersList,
  resolveImageUrl,
} from '../../../services/story/storyHopenityApi';
import { isMusicBlocked } from '../../../services/story/musicPlayback';
import { ViewerInteractive } from '../shared/InteractiveSticker';
import { StoryIcon } from '../shared/StoryIcon';
import type { StoryViewerGroup } from './storyGroups';
import { StoryInsightsModal } from './StoryInsightsModal';
import styles from './styles';
import { StoryCubeFace } from './StoryCubeFace';
import { StoryMusic, type StoryMusicHandle } from './StoryMusic';
import { StoryReplyBar } from './StoryReplyBar';
import { StoryScrim } from './StoryScrim';
import { StoryVideo } from './StoryVideo';
import { AHEAD, preloadStories } from '../../../services/story/storyPreload';
import { StoryPostEmbed } from './StoryPostEmbed';
import { useT } from '../../../hooks/useT';
import { openHopenityPost } from '../../../services/hopenityLinking';
import { fetchHopenityPost } from '../../../services/hopenityPostService';
import { findPostLink } from '../../../utils/postLinks';

import { Dialog } from '../../AppDialog';
const afterPaint = (fn: () => void) => {
  requestAnimationFrame(() => requestAnimationFrame(fn));
};

// A story's still picture: the photo, or a video's poster.
const stillOf = (story: ViewerStory | undefined): string | null => {
  if (story?.type === 'image') return story.image?.uri || null;
  if (story?.type === 'video') return story.thumbnail || null;
  return null;
};

// The story layer has no background of its own: the screen behind is black anyway, and this lets
// the cube face held over a swap show cleanly.
const MAIN_LAYER = { flex: 1 } as const;

const REACTION_GIF: Record<string, any> = {
  LOVE: GIF_LOVE_REACT,
  WOW: GIF_WOW_REACT,
  CARE: GIF_CARE_REACT,
  HAHA: GIF_LAUGHING_REACT,
  ANGRY: GIF_ANGRY_REACT,
  SAD: GIF_CRYING_REACT,
  VICTORY: GIF_VICTORY_REACT,
};

// The session-wide mute choice (Hopenity's useSessionMuted): muting one story mutes the next, until unmuted.
let sessionMuted = false;
const useSessionMuted = (): [boolean, () => void] => {
  const [muted, setMuted] = useState(sessionMuted);
  const toggle = useCallback(() => {
    sessionMuted = !sessionMuted;
    setMuted(sessionMuted);
  }, []);
  return [muted, toggle];
};

function formatStoryTime(createdAt?: string | null): string {
  if (!createdAt) return '';
  try {
    const date = new Date(createdAt);
    if (isNaN(date.getTime())) return '';
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  } catch {
    return '';
  }
}

/** Resolve background_color: hex (#0084FF) or Tailwind class (bg-red-500) from web → hex for RN */
function resolveBackgroundColor(bg?: string | null): string {
  if (!bg || typeof bg !== 'string') return '#0084FF';
  const t = bg.trim();
  if (t.startsWith('#')) return t;
  const TAILWIND_TO_HEX: Record<string, string> = {
    'bg-primary': '#0084FF',
    'bg-primary/70': '#0084FF',
    'bg-red-500': '#ef4444',
    'bg-green-500': '#22c55e',
    'bg-purple-500': '#a855f7',
    'bg-pink-500': '#FF4E8C',
    'bg-orange-500': '#f97316',
    'bg-zinc-900': '#18181b',
    'bg-indigo-500': '#6366f1',
    'bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500': '#6366f1',
  };
  return TAILWIND_TO_HEX[t] ?? '#0084FF';
}

function hasRenderableStoryContent(story: any): boolean {
  if (!story) return false;
  const type = String(story?.type ?? '').toUpperCase();
  const content = String(story?.content ?? '').trim();
  const mediaUrl = String(story?.media_url ?? '').trim();
  const thumbnailUrl = String(story?.thumbnail_url ?? '').trim();

  if (type === 'TEXT') return content.length > 0;
  if (type === 'VIDEO' || type === 'PHOTO') {
    return mediaUrl.length > 0 || thumbnailUrl.length > 0;
  }
  return content.length > 0 || mediaUrl.length > 0 || thumbnailUrl.length > 0;
}

export type ViewerStory = {
  id: string | number;
  type: 'image' | 'video' | 'text' | 'pending';
  image?: { uri: string };
  video?: { uri: string };
  thumbnail?: string;
  content: string;
  background_color?: string;
  profile: string;
  name: string;
  userId?: string;
  pageId?: string;
  isPage: boolean;
  is_verified: boolean;
  time: string;
  musicUrl: string | null;
  musicTitle?: string | null;
  musicBlocked?: boolean;
  interactive?: any;
  chithiTo?: string;
  view_count: number;
  reaction_count: number;
};

function mapApiStoriesToComponent(group: StoryViewerGroup): ViewerStory[] {
  const stories = Array.isArray(group?.stories)
    ? group.stories.filter(story => hasRenderableStoryContent(story))
    : [];
  const user = group?.user ?? ({} as StoryViewerGroup['user']);
  const profileImg = user?.image ?? '';
  const name = user?.name ?? 'Unknown';

  if (stories.length === 0) {
    const fallbackStory = Array.isArray(group?.stories) ? group.stories[0] : null;
    return [
      {
        id: fallbackStory?.id ?? `pending-${user?.id ?? user?.user_id ?? name}`,
        type: 'pending',
        content: 'Story is still processing. It will appear automatically when the upload finishes.',
        background_color: '#0F172A',
        profile: profileImg,
        name,
        userId: user?.isPage ? undefined : (user?.user_id ?? user?.id),
        pageId: user?.isPage ? (user?.user_id ?? String(user?.id ?? '')) : undefined,
        isPage: Boolean(user?.isPage),
        is_verified: user?.is_verified ?? false,
        time: formatStoryTime(fallbackStory?.created_at),
        musicUrl: null,
        view_count: fallbackStory?.view_count ?? 0,
        reaction_count: fallbackStory?.reaction_count ?? 0,
      },
    ];
  }

  return stories.map(s => {
    const type = (s?.type ?? (s?.media_url ? 'PHOTO' : 'TEXT')).toUpperCase();
    const isVideo = type === 'VIDEO';
    const isText = type === 'TEXT';
    const videoUrl = typeof s?.media_url === 'string' ? s.media_url : '';
    const imageUrl = s?.thumbnail_url ?? s?.media_url ?? '';
    // A paused / rejected track is not played, and a video that has it mixed in plays silent (see musicBlocked below).
    const musicBlocked = isMusicBlocked(s?.music);
    const music = (s?.music ?? null) as Record<string, any> | null;
    const musicUrl: string | null = musicBlocked
      ? null
      : (s?.music_url ?? music?.audio_url ?? music?.audio ?? null);
    const thumbnailUrl = typeof s?.thumbnail_url === 'string' ? s.thumbnail_url : imageUrl;
    const shouldFallbackVideoToImage = isVideo && !videoUrl && !!imageUrl;

    return {
      id: s?.id,
      type: isText ? 'text' : shouldFallbackVideoToImage ? 'image' : isVideo ? 'video' : 'image',
      image: isText || (isVideo && !shouldFallbackVideoToImage) ? undefined : { uri: imageUrl },
      video: isVideo && !shouldFallbackVideoToImage ? { uri: videoUrl } : undefined,
      thumbnail: thumbnailUrl || undefined,
      content: s?.content ?? '',
      background_color: isText ? resolveBackgroundColor(s?.background_color) : undefined,
      profile: profileImg,
      name,
      userId: user?.isPage ? undefined : (user?.user_id ?? user?.id),
      pageId: user?.isPage ? (user?.user_id ?? String(user?.id ?? '')) : undefined,
      isPage: Boolean(user?.isPage),
      is_verified: user?.is_verified ?? false,
      time: formatStoryTime(s?.created_at),
      musicUrl: musicUrl?.trim() || null,
      musicTitle: musicUrl ? [music?.title, music?.artist].filter(Boolean).join(' · ') || null : null,
      musicBlocked,
      interactive: s?.interactive ?? null,
      chithiTo: String(user?.username ?? ''),
      view_count: s?.view_count ?? 0,
      reaction_count: s?.reaction_count ?? 0,
    } as ViewerStory;
  });
}

type StoryProp = {
  onFinishStory: () => void;
  storyGroups?: StoryViewerGroup[];
  initialGroupIndex?: number;
  /** Where the tapped story is on screen: the viewer grows out of it and closes back into it. */
  origin?: { x: number; y: number; width: number; height: number };
  token?: string | null;
  /** HopeChat: who I may reply to (the old viewer's friends-only rule). */
  canReplyToGroup?: (group: StoryViewerGroup) => boolean;
  /** Tapping the name / avatar. Hopenity opens the profile; HopeChat opens the chat. */
  onOpenAuthor?: (group: StoryViewerGroup) => void;
  /** Tapping a person in the insights sheet. */
  onOpenPerson?: (userId: string, name: string, image: string | null) => void;
  /** The Chithi sticker on someone else's story. */
  onChithi?: (username: string) => void;
  /** Delete one of my stories (the viewer has already closed). */
  onDeleteStory?: (storyId: string | number, group: StoryViewerGroup) => void;
};

const { width, height } = Dimensions.get('window');
const SWIPE_THRESHOLD = width * 0.2;
const SWIPE_DOWN_THRESHOLD = 90;
const OPEN_MS = 260;
const CLOSE_MS = 220;

const MUSIC_STORY_MIN_MS = 15000;

const REACTION_TYPES = ['LOVE', 'VICTORY', 'WOW', 'CARE', 'HAHA', 'ANGRY', 'SAD'] as const;

const StoryComponent: React.FC<StoryProp> = ({
  onFinishStory,
  storyGroups = [],
  initialGroupIndex = 0,
  origin,
  token,
  canReplyToGroup,
  onOpenAuthor,
  onOpenPerson,
  onChithi,
  onDeleteStory,
}) => {
  const insets = useSafeAreaInsets();
  const t = useT();

  // Ordered groups: viewed groups move to end
  const [orderedGroups, setOrderedGroups] = useState<StoryViewerGroup[]>(() =>
    Array.isArray(storyGroups) && storyGroups.length > 0 ? [...storyGroups] : []
  );
  const [currentGroupIndex, setCurrentGroupIndex] = useState(
    Math.min(initialGroupIndex, (storyGroups?.length ?? 1) - 1)
  );
  const translateX = useSharedValue(0);
  // 1 from the start of a turn until the next person is fully in place; a swipe in between waits for it.
  const turning = useSharedValue(0);
  const turningRef = useRef(false);

  // Opening and closing: the viewer grows out of the tapped card over Home, and shrinks back into it. Home stays
  // where it is underneath, and it is all one transform on the UI thread.
  const open = useSharedValue(0);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const originX = useSharedValue(origin ? origin.x + origin.width / 2 - width / 2 : 0);
  const originY = useSharedValue(origin ? origin.y + origin.height / 2 - height / 2 : 0);
  const originScale = useSharedValue(origin ? origin.width / width : 0.86);
  // True once the opening has landed: players and the neighbours' faces are set up only then.
  const [opened, setOpened] = useState(false);
  const closingRef = useRef(false);
  const openingRef = useRef(false);
  // Starts once the first picture is drawn (or a moment later on a slow network), so nothing pops in on the way.
  const startOpening = useCallback(() => {
    if (openingRef.current) return;
    openingRef.current = true;
    afterPaint(() => {
      if (closingRef.current) return;
      open.value = withTiming(1, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) }, (finished) => {
        if (!finished) return;
        runOnJS(setOpened)(true);
      });
    });
  }, [open]);
  useEffect(() => {
    const timer = setTimeout(startOpening, 220);
    return () => {
      clearTimeout(timer);
    };
  }, [startOpening]);
  // ±1 while the arriving cube face is held in the middle over a swap (see releaseFace).
  const holdFace = useSharedValue<0 | 1 | -1>(0);
  // Fades the held face out once the real story is drawn under it.
  const faceFade = useSharedValue(1);
  // Stills: one picture view per story (this one, the last one shown, and the next ones, loaded unseen at their real
  // size). Moving on only switches which is visible, so there is no blank frame while Android sets up a new picture.
  const [loadedStills, setLoadedStills] = useState<ReadonlySet<string>>(() => new Set());
  const [shownStill, setShownStill] = useState<string | null>(null);
  // Turn the cube a whole face (-1: to the next person, 1: back), then, once the flat face has been
  // painted, run `done` on the JS side.
  const turnCube = useCallback(
    (dir: 1 | -1, done: () => void) => {
      turning.value = 1;
      const doneAfterPaint = () => afterPaint(done);
      translateX.value = withTiming(
        dir * width,
        { duration: 340, easing: Easing.inOut(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(doneAfterPaint)();
        }
      );
    },
    [translateX, turning]
  );

  // Sync when storyGroups prop changes (e.g. from API)
  const syncedGroupsRef = useRef(storyGroups);
  useEffect(() => {
    if (syncedGroupsRef.current === storyGroups) return;
    syncedGroupsRef.current = storyGroups;
    if (Array.isArray(storyGroups) && storyGroups.length > 0) {
      setOrderedGroups([...storyGroups]);
      setCurrentGroupIndex(Math.min(initialGroupIndex, storyGroups.length - 1));
    }
  }, [storyGroups, initialGroupIndex]);

  const currentGroupRef = useRef<StoryViewerGroup | null>(null);
  const storiesRef = useRef<ViewerStory[]>([]);

  const stableStories = useMemo(() => {
    if (!Array.isArray(orderedGroups) || orderedGroups.length === 0) {
      currentGroupRef.current = null;
      storiesRef.current = [];
      return storiesRef.current;
    }

    const group = orderedGroups[currentGroupIndex];
    if (!group) {
      currentGroupRef.current = null;
      storiesRef.current = [];
      return storiesRef.current;
    }

    if (group !== currentGroupRef.current) {
      currentGroupRef.current = group;
      storiesRef.current = mapApiStoriesToComponent(group);
    }

    return storiesRef.current;
  }, [orderedGroups, currentGroupIndex]);

  const [currentStoryIndex, setCurrentStoryIndex] = useState(0);
  // Each story has its own progress value, so a new bar starts empty in the same frame the old one fills up.
  const progressKey = `${currentGroupIndex}-${currentStoryIndex}-${stableStories[currentStoryIndex]?.id ?? ''}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const progressAnim = useMemo(() => new Animated.Value(0), [progressKey]);
  const pausedProgress = useRef(0);
  const [isPaused, setIsPaused] = useState(false);
  const pausedByBlurRef = useRef(false);
  const currentStory = stableStories[currentStoryIndex];
  // A text story that links a Hopenity post shows the post (see StoryPostEmbed).
  const currentContent = currentStory?.type === 'text' ? currentStory.content : null;
  const postLink = useMemo(() => findPostLink(currentContent), [currentContent]);
  const hasPostLink = !!postLink;
  const [postCard, setPostCard] = useState<{ key: string; rect: LayoutRectangle } | null>(null);
  // The session-wide mute choice (shared with feed videos): muting one story or video mutes the next, until unmuted.
  const [isMuted, toggleSessionMute] = useSessionMuted();
  const musicRef = useRef<StoryMusicHandle>(null);
  // Which story's video has its first frame on screen. Tied to the story, so the next one never starts as "ready".
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const isVideoReady = readyKey === progressKey;
  const progressKeyRef = useRef(progressKey);
  progressKeyRef.current = progressKey;
  const storyDurationRef = useRef(6000);
  const videoRef = useRef<VideoRef>(null);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const insightsModalRef = useRef<BottomSheetModal>(null);
  const [insightsTab, setInsightsTab] = useState<'viewers' | 'reactions'>('viewers');
  const [isInsightsOpen, setIsInsightsOpen] = useState(false);

  const currentGroup = orderedGroups[currentGroupIndex];
  const groupIndexRef = useRef(currentGroupIndex);
  groupIndexRef.current = currentGroupIndex;
  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;
  const progressAnimRef = useRef(progressAnim);
  progressAnimRef.current = progressAnim;
  const stopProgress = useCallback(() => {
    const anim = progressAnimRef.current;
    anim.stopAnimation((value) => {
      if (anim === progressAnimRef.current) pausedProgress.current = value;
    });
  }, []);

  const currentStill = stillOf(currentStory);
  const stillReady = !currentStill || loadedStills.has(currentStill);
  // Not loaded yet: the last picture may stay for a blink, never longer (it belongs to another story).
  const [slowKey, setSlowKey] = useState<string | null>(null);
  const contentReady = stillReady && ((currentStory?.type !== 'video' && !hasPostLink) || isVideoReady);
  const contentReadyRef = useRef(contentReady);
  contentReadyRef.current = contentReady;
  const isSlow = slowKey === progressKey && !contentReady;
  useEffect(() => {
    if (contentReady) return undefined;
    const timer = setTimeout(() => setSlowKey(progressKey), 450);
    return () => clearTimeout(timer);
  }, [contentReady, progressKey]);
  const visibleStill = stillReady ? currentStill : isSlow ? null : shownStill;
  // (The people either side are already drawn, as the cube's faces.)
  const stills = [
    ...new Set(
      [
        shownStill,
        currentStill,
        ...(opened ? [stillOf(stableStories[currentStoryIndex + 1]), stillOf(stableStories[currentStoryIndex + 2])] : []),
      ].filter((uri): uri is string => !!uri)
    ),
  ];
  // The next five stories, on into the next people, are fetched while this one plays.
  useEffect(() => {
    if (!opened || !contentReady) return;
    const ahead = stableStories.slice(currentStoryIndex + 1);
    for (let g = currentGroupIndex + 1; ahead.length < AHEAD && g < orderedGroups.length; g++) ahead.push(...mapApiStoriesToComponent(orderedGroups[g]));
    preloadStories(ahead.slice(0, AHEAD).map(s => ({ still: stillOf(s), video: s.type === 'video' ? s.video?.uri : null, music: s.musicUrl })));
  }, [opened, contentReady, stableStories, currentStoryIndex, currentGroupIndex, orderedGroups]);
  const onStillLoaded = useCallback((uri: string) => {
    setLoadedStills((prev) => (prev.has(uri) ? prev : new Set(prev).add(uri)));
  }, []);
  const isOwnStory = Boolean(currentGroup?.user?.isOwn);
  const currentStoryId = currentStory?.id;
  // Guest / welcome stories, and a story just posted from this phone (`local_…`) are not real stories on the server.
  const isFillerStory = /^(guest-|welcome-|local_)/.test(String(currentStoryId ?? ''));

  // Record story view when viewing someone else's story
  useEffect(() => {
    if (!isOwnStory && currentStoryId != null && token && !isFillerStory) {
      void markStoryViewed(String(currentStoryId), token);
    }
  }, [currentStoryId, isOwnStory, token, isFillerStory]);

  // Eagerly fetch view/reaction counts for own stories so badges show correct numbers
  useEffect(() => {
    if (!isOwnStory || currentStoryId == null || !token || isFillerStory) return;
    let cancelled = false;
    Promise.all([fetchStoryViewersList(currentStoryId, token), fetchStoryReactionsList(currentStoryId, token)])
      .then(([vRes, rRes]) => {
        if (cancelled) return;
        const viewers = Array.isArray(vRes?.responseObject) ? vRes.responseObject.length : 0;
        const reactions = Array.isArray(rRes?.responseObject) ? rRes.responseObject.length : 0;
        applyCounts(viewers, reactions);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStoryId, isOwnStory, token]);

  const isFocused = useIsFocused();

  // Pause story when screen loses focus (e.g. navigating to user profile),
  // resume when returning — but only if we were the ones who paused it.
  useEffect(() => {
    if (!isFocused) {
      if (!isPaused) {
        pausedByBlurRef.current = true;
        setIsPaused(true);
      }
    } else if (pausedByBlurRef.current) {
      pausedByBlurRef.current = false;
      setIsPaused(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  // Shrink back into the card (or away, when the story on screen is not the one that was tapped), then leave.
  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    Keyboard.dismiss();
    stopProgress();
    if (groupIndexRef.current !== initialGroupIndex || !origin) {
      originX.value = 0;
      originY.value = dragY.value > 0 ? height * 0.35 : 0;
      originScale.value = dragY.value > 0 ? 0.5 : 0.86;
    }
    open.value = withTiming(0, { duration: CLOSE_MS, easing: Easing.inOut(Easing.quad) }, () => {
      runOnJS(onFinishStory)();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onFinishStory, initialGroupIndex, origin]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        requestClose();
        return true;
      });
      return () => sub.remove();
    }, [requestClose])
  );

  const advanceToGroup = useCallback(
    (nextIdx: number) => {
      if (nextIdx >= orderedGroups.length) {
        // No more groups — close the viewer.
        requestClose();
        return;
      }
      const swap = () => {
        setCurrentGroupIndex(nextIdx);
        setCurrentStoryIndex(0);
      };
      stopProgress();
      turningRef.current = true;
      // A swipe has already turned the cube; a tap or a finished story turns it here first.
      if (translateX.value <= -width * 0.99) swap();
      else turnCube(-1, swap);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orderedGroups.length, requestClose, turnCube]
  );

  const goToNextGroup = useCallback(() => {
    advanceToGroup(currentGroupIndex + 1);
  }, [advanceToGroup, currentGroupIndex]);

  const goToPreviousGroup = useCallback(() => {
    if (currentGroupIndex > 0) {
      const swap = () => {
        setCurrentGroupIndex((i) => i - 1);
        setCurrentStoryIndex(0);
      };
      stopProgress();
      turningRef.current = true;
      if (translateX.value >= width * 0.99) swap();
      else turnCube(1, swap);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentGroupIndex]);

  const renderStoryContent = (story: ViewerStory) => {
    if (!story) return null;
    const hasMusic = !!story.musicUrl;

    switch (story.type) {
      case 'image':
        // Its still is the picture.
        return null;
      case 'video': {
        return (
          <StoryVideo
            key={progressKey}
            uri={story.video?.uri ?? ''}
            hasStill={!!story.thumbnail}
            canLoad={opened}
            paused={isPaused}
            muted={isMuted || hasMusic || Boolean(story.musicBlocked)}
            repeat={hasMusic}
            videoRef={videoRef}
            onReady={handleVideoReady}
            onTime={hasMusic ? handleVideoTime : undefined}
          />
        );
      }
      case 'text':
        if (postLink) {
          return (
            <StoryPostEmbed
              key={progressKey}
              link={postLink}
              backgroundColor={story.background_color ?? '#0084FF'}
              onCardLayout={rect => setPostCard({ key: progressKey, rect })}
              video={{
                canLoad: opened,
                paused: isPaused,
                muted: isMuted || hasMusic,
                repeat: hasMusic,
                videoRef,
                onReady: handleVideoReady,
              }}
            />
          );
        }
        return (
          <View style={[styles.backgroundImage, local.textStory, { backgroundColor: story.background_color ?? '#0084FF' }]}>
            <Text style={local.textStoryText}>{story.content ?? ''}</Text>
          </View>
        );
      case 'pending':
        return (
          <View style={[styles.backgroundImage, local.textStory, { backgroundColor: '#0F172A' }]}>
            <AnimatedRN.View style={local.pendingIcon}>
              <StoryIcon name="cloud-upload-outline" size={30} color="#FFFFFF" />
            </AnimatedRN.View>
            <Text style={local.pendingTitle}>Uploading story</Text>
            <Text style={local.pendingBody}>{story.content}</Text>
          </View>
        );
      default:
        return null;
    }
  };

  const goToNextStory = useCallback(() => {
    if (turningRef.current || closingRef.current) return;
    if (currentStoryIndex < stableStories.length - 1) {
      setCurrentStoryIndex((i) => i + 1);
    } else {
      // Last story in group — advance to next group (or close if no more groups).
      goToNextGroup();
    }
  }, [currentStoryIndex, stableStories.length, goToNextGroup]);

  const runProgressAnimation = useCallback(() => {
    // Dynamic duration based on story type (text/image: 6s, video: actual duration)
    const baseDuration =
      currentStory?.type === 'image' || (currentStory?.type === 'text' && !hasPostLink)
        ? 6000
        : storyDurationRef.current;
    // A story with music stays up long enough to hear it (a short video loops under it).
    const duration = currentStory?.musicUrl ? Math.max(baseDuration, MUSIC_STORY_MIN_MS) : baseDuration;

    progressAnim.setValue(pausedProgress.current);
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: (1 - pausedProgress.current) * duration,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        goToNextStory();
      }
    });
  }, [currentStory?.type, currentStory?.musicUrl, hasPostLink, goToNextStory, progressAnim]);

  const runProgressAnimationRef = useRef(runProgressAnimation);

  useEffect(() => {
    runProgressAnimationRef.current = runProgressAnimation;
  }, [runProgressAnimation]);

  // How full each bar is, as a scale from its left edge. Scaling runs on the native driver, so the
  // bar fills without a JS layout pass on every frame (it used to animate width, which competed
  // with drawing the next person during a swipe).
  const getProgressBarScale = (storyIndex: number, currentIndex: number) => {
    if (currentIndex > storyIndex) return 1; // viewed
    if (currentIndex === storyIndex) return progressAnim; // being viewed
    return 0; // not viewed yet
  };

  const goToPreviousStory = useCallback(() => {
    if (turningRef.current || closingRef.current) return;
    if (isPaused) setIsPaused(false);
    if (currentStoryIndex === 0) {
      if (currentGroupIndex > 0) {
        goToPreviousGroup();
      } else {
        // Nobody before: this story starts again.
        pausedProgress.current = 0;
        progressAnim.setValue(0);
        videoRef.current?.seek(0);
        runProgressAnimationRef.current();
      }
    } else {
      setCurrentStoryIndex((i) => i - 1);
    }
  }, [currentStoryIndex, currentGroupIndex, goToPreviousGroup, isPaused, progressAnim]);

  // Press and hold: the story stops and everything over it fades away, so only the picture is left.
  const chrome = useSharedValue(1);
  const chromeStyle = useAnimatedStyle(() => ({ opacity: chrome.value }));
  const handlePressIn = () => {
    setIsPaused(true);
    chrome.value = withTiming(0, { duration: 160 });
  };

  const handlePressOut = () => {
    setIsPaused(false);
    chrome.value = withTiming(1, { duration: 160 });
  };

  const handleSwipeToNext = useCallback(() => {
    // goToNextGroup handles the last-group case by calling onFinishStory internally.
    goToNextGroup();
  }, [goToNextGroup]);

  const handleSwipeToPrev = useCallback(() => {
    if (currentGroupIndex > 0) {
      goToPreviousGroup();
    } else {
      goToPreviousStory();
    }
  }, [currentGroupIndex, goToPreviousGroup, goToPreviousStory]);

  // While a finger drags the story nothing may move on by itself. Done without a re-render, so the drag starts clean.
  const holdForDrag = useCallback(() => {
    stopProgress();
    videoRef.current?.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const resumeAfterDrag = useCallback(() => {
    if (closingRef.current || turningRef.current || isPausedRef.current) return;
    videoRef.current?.resume();
    if (contentReadyRef.current) runProgressAnimationRef.current();
  }, []);

  // A swipe made while the last turn is still landing is not lost: it runs as soon as that one is done.
  const queuedTurnRef = useRef<0 | 1 | -1>(0);
  const runQueuedTurn = useCallback(() => {
    const dir = queuedTurnRef.current;
    if (!dir || turningRef.current || closingRef.current) return;
    queuedTurnRef.current = 0;
    if (dir === -1) goToNextGroup();
    else goToPreviousGroup();
  }, [goToNextGroup, goToPreviousGroup]);
  const queueTurn = useCallback(
    (dir: 1 | -1) => {
      queuedTurnRef.current = dir;
      runQueuedTurn();
    },
    [runQueuedTurn]
  );

  // Built once per handler change, not on every render: the viewer re-renders all the time
  // (progress, playback), and a new gesture object makes the detector re-attach each time.
  const hasPrevGroup = currentGroupIndex > 0;
  const hasNextGroup = currentGroupIndex < orderedGroups.length - 1;
  const hasPrev = useSharedValue(hasPrevGroup);
  const hasNext = useSharedValue(hasNextGroup);
  useLayoutEffect(() => {
    hasPrev.value = hasPrevGroup;
    hasNext.value = hasNextGroup;
  }, [hasPrev, hasNext, hasPrevGroup, hasNextGroup]);
  // The gesture is built once and reaches the latest handlers through this: rebuilding it when the person changes
  // dropped a swipe that was already under way, so quick swipes in a row were lost.
  const gestureHandlers = useRef({ handleSwipeToNext, handleSwipeToPrev, requestClose, queueTurn });
  gestureHandlers.current = { handleSwipeToNext, handleSwipeToPrev, requestClose, queueTurn };
  // Swap only after the flat face has been painted: setting up the new story (its player above
  // all) is heavy, and doing it in the turn's last frame froze the cube just short of flat.
  const swipeNextAfterPaint = useCallback(() => afterPaint(() => gestureHandlers.current.handleSwipeToNext()), []);
  const swipePrevAfterPaint = useCallback(() => afterPaint(() => gestureHandlers.current.handleSwipeToPrev()), []);
  const swipeNext = useCallback(() => gestureHandlers.current.handleSwipeToNext(), []);
  const swipeClose = useCallback(() => gestureHandlers.current.requestClose(), []);
  const swipeQueue = useCallback((dir: 1 | -1) => gestureHandlers.current.queueTurn(dir), []);
  // Which way this drag goes, decided once as it starts: 1 sideways (turn), 2 down (close), 3 up (nothing), 0 not known yet.
  const axis = useSharedValue(0);
  const baseX = useSharedValue(0);
  const markTurning = useCallback(() => {
    turningRef.current = true;
  }, []);
  const panGesture = useMemo(() => Gesture.Pan()
    .activeOffsetX([-14, 14])
    .activeOffsetY([-25, 18])
    .onStart((e) => {
      baseX.value = e.translationX;
      axis.value = 0;
      if (!turning.value) runOnJS(holdForDrag)();
    })
    .onUpdate((e) => {
      if (axis.value === 0) {
        const [x, y] = [Math.abs(e.translationX), Math.abs(e.translationY)];
        if (x + y < 4) return;
        axis.value = x >= y ? 1 : e.translationY > 0 ? 2 : 3;
      }
      if (axis.value === 1) {
        // The last turn is still landing: start from here once it has, with no jump.
        if (turning.value) {
          baseX.value = e.translationX;
          return;
        }
        const tx = e.translationX - baseX.value;
        // Nobody on that side: the story only gives a little, there is no face to turn to.
        translateX.value = (tx > 0 && !hasPrev.value) || (tx < 0 && !hasNext.value) ? tx * 0.2 : tx;
      } else if (axis.value === 2) {
        dragX.value = e.translationX;
        dragY.value = Math.max(0, e.translationY);
      }
    })
    .onEnd((e) => {
      const settle = { duration: 220, easing: Easing.out(Easing.cubic) };
      // A flick so quick that no movement was reported: its speed says which way it went.
      const flick = axis.value === 0;
      if (flick) {
        const [x, y] = [Math.abs(e.velocityX), Math.abs(e.velocityY)];
        if (Math.max(x, y) > 300) axis.value = x >= y ? 1 : e.velocityY > 0 ? 2 : 3;
      }
      if (axis.value === 2) {
        if (dragY.value > SWIPE_DOWN_THRESHOLD || (e.velocityY > 500 && (flick || dragY.value > 20))) {
          runOnJS(swipeClose)();
          return;
        }
        dragX.value = withTiming(0, settle);
        dragY.value = withTiming(0, settle);
        runOnJS(resumeAfterDrag)();
        return;
      }
      if (axis.value !== 1) {
        runOnJS(resumeAfterDrag)();
        return;
      }
      // The whole swipe counts, also the part made while the last turn was still landing (the cube did not move then).
      const vx = e.velocityX;
      const swiped = Math.abs(e.translationX) > SWIPE_THRESHOLD || Math.abs(vx) > 300;
      const dir = Math.sign(Math.abs(vx) > 300 ? vx : e.translationX);
      if (turning.value) {
        if (swiped) runOnJS(swipeQueue)(dir < 0 ? -1 : 1);
        return;
      }
      const still = Math.abs(translateX.value) < 1;
      const tx = still && swiped ? dir : translateX.value;
      const far = still ? swiped : Math.abs(tx) > SWIPE_THRESHOLD;

      // Horizontal swipe: finish the cube turn from where the finger left it, at the finger's
      // speed, so the next person's face lands in the middle; the swap happens only then.
      const turnMs = (left: number, v: number) =>
        Math.max(200, Math.min(340, (left / Math.max(Math.abs(v), 900)) * 1000));
      if (!hasNext.value && (tx < -SWIPE_THRESHOLD * 0.2 || vx < -500)) {
        // Past the last person: the viewer ends.
        translateX.value = withTiming(0, settle);
        runOnJS(swipeNext)();
      } else if (hasNext.value && tx < 0 && vx < 300 && (far || vx < -300)) {
        turning.value = 1;
        runOnJS(markTurning)();
        translateX.value = withTiming(
          -width,
          { duration: turnMs(width + tx, vx), easing: Easing.out(Easing.quad) },
          (finished) => {
            if (finished) runOnJS(swipeNextAfterPaint)();
          }
        );
      } else if (hasPrev.value && tx > 0 && vx > -300 && (far || vx > 300)) {
        turning.value = 1;
        runOnJS(markTurning)();
        translateX.value = withTiming(
          width,
          { duration: turnMs(width - tx, vx), easing: Easing.out(Easing.quad) },
          (finished) => {
            if (finished) runOnJS(swipePrevAfterPaint)();
          }
        );
      } else {
        // Not far enough: settle back softly.
        translateX.value = withTiming(0, settle);
        runOnJS(resumeAfterDrag)();
      }
    }),
    // Shared values and these callbacks never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: open.value * (1 - Math.min(dragY.value / (height * 0.6), 1) * 0.75),
  }));
  const stageStyle = useAnimatedStyle(() => {
    const o = open.value;
    const pulled = 1 - Math.min(dragY.value / height, 1) * 0.5;
    return {
      opacity: interpolate(o, [0, 0.35], [0.01, 1], 'clamp'),
      borderRadius: o < 1 || dragY.value > 0 ? 24 : 0,
      transform: [
        { translateX: interpolate(o, [0, 1], [originX.value, dragX.value]) },
        { translateY: interpolate(o, [0, 1], [originY.value, dragY.value]) },
        { scale: interpolate(o, [0, 1], [originScale.value, pulled]) },
      ],
    };
  });

  // Person to person is a cube turn, as on Instagram. translateX is the turn (-width..width).
  // The current story slides with the finger and swings on the edge it shares with the face coming
  // in: going to the next person it hinges on its right edge and the next person comes in from the
  // right on their left edge; going back, the reverse. All on the UI thread, nothing re-renders.
  const animatedContentStyle = useAnimatedStyle(() => {
    const turn = Math.max(-1, Math.min(1, translateX.value / width));
    return {
      transformOrigin: turn < 0 ? 'right center' : 'left center',
      transform: [
        { perspective: 1200 },
        { translateX: translateX.value },
        { rotateY: `${turn * 90}deg` },
      ],
      opacity: 1 - Math.abs(turn) * 0.4,
    };
  });
  const nextFaceStyle = useAnimatedStyle(() => {
    const turn = holdFace.value === -1 ? -1 : Math.max(-1, Math.min(0, translateX.value / width));
    return {
      opacity: turn < 0 ? (0.6 + -turn * 0.4) * faceFade.value : 0,
      zIndex: turn < 0 ? 2 : 0,
      transformOrigin: 'left center',
      transform: [
        { perspective: 1200 },
        { translateX: width * (1 + turn) },
        { rotateY: `${(1 + turn) * 90}deg` },
      ],
    };
  });
  const prevFaceStyle = useAnimatedStyle(() => {
    const turn = holdFace.value === 1 ? 1 : Math.max(0, Math.min(1, translateX.value / width));
    return {
      opacity: turn > 0 ? (0.6 + turn * 0.4) * faceFade.value : 0,
      zIndex: turn > 0 ? 2 : 0,
      transformOrigin: 'right center',
      transform: [
        { perspective: 1200 },
        { translateX: width * (turn - 1) },
        { rotateY: `${(turn - 1) * 90}deg` },
      ],
    };
  });

  // The faces show the people either side of `faceGroupIndex`. It follows the current person only
  // after the turn has been put back to 0, so at the swap the face in the middle keeps showing the
  // person who is arriving until the real story is in place, with no frame of anyone else.
  const [faceGroupIndex, setFaceGroupIndex] = useState(currentGroupIndex);
  const moveFacesOn = useCallback(() => setFaceGroupIndex(groupIndexRef.current), []);
  const faceHeldRef = useRef(false);
  const releaseFace = useCallback(() => {
    if (!faceHeldRef.current) return;
    faceHeldRef.current = false;
    // A few frames so what just loaded is on screen under the face, then a short fade (the two
    // look the same, so it reads as nothing happening), then the faces move on, hidden.
    let frames = 2;
    const tick = () => {
      if (--frames > 0) {
        requestAnimationFrame(tick);
        return;
      }
      faceFade.value = withTiming(0, { duration: 90 }, (finished) => {
        if (!finished) return;
        holdFace.value = 0;
        runOnJS(moveFacesOn)();
      });
    };
    requestAnimationFrame(tick);
  }, [holdFace, faceFade, moveFacesOn]);
  // The story's picture is on screen: the cube face held over it can go, and the viewer can open.
  useEffect(() => {
    if (!stillReady) return;
    setShownStill(currentStill);
    releaseFace();
    startOpening();
  }, [stillReady, currentStill, progressKey, releaseFace, startOpening]);
  const handleVideoReady = useCallback(
    (durationMs: number | null) => {
      storyDurationRef.current = durationMs ?? 6000;
      setReadyKey(progressKeyRef.current);
      releaseFace();
    },
    [releaseFace]
  );
  const handleVideoTime = useCallback((seconds: number) => musicRef.current?.setTime(seconds), []);
  const nextFace = useMemo(() => {
    const group = orderedGroups[faceGroupIndex + 1];
    return group ? { story: mapApiStoriesToComponent(group)[0], count: group.stories.length, own: group.user.isOwn, reply: !!token && !group.user.isPage && (canReplyToGroup?.(group) ?? true) } : null;
  }, [orderedGroups, faceGroupIndex, token, canReplyToGroup]);
  const prevFace = useMemo(() => {
    const group = orderedGroups[faceGroupIndex - 1];
    return group ? { story: mapApiStoriesToComponent(group)[0], count: group.stories.length, own: group.user.isOwn, reply: !!token && !group.user.isPage && (canReplyToGroup?.(group) ?? true) } : null;
  }, [orderedGroups, faceGroupIndex, token, canReplyToGroup]);

  // The post opens in Hopenity: the story waits, and goes on when HopeChat is back in front.
  const pausedForPostRef = useRef(false);
  const cardHeldRef = useRef(false);
  const openPost = (postId: string) => {
    pausedForPostRef.current = true;
    setIsPaused(true);
    openHopenityPost(postId).catch(() => undefined);
  };
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' || !pausedForPostRef.current) return;
      pausedForPostRef.current = false;
      setIsPaused(false);
    });
    return () => sub.remove();
  }, []);
  // The posts linked by the stories next in line are fetched ahead.
  const upcomingContents = [stableStories[currentStoryIndex + 1], nextFace?.story, prevFace?.story]
    .map(s => (s?.type === 'text' ? s.content : ''))
    .join('\n\n');
  useEffect(() => {
    upcomingContents.split('\n\n').forEach(content => {
      const link = findPostLink(content);
      if (link) void fetchHopenityPost(link.postId);
    });
  }, [upcomingContents]);

  const pausePlay = () => {
    if (isPaused) {
      setIsPaused(false);
    } else {
      setIsPaused(true);
    }
  };

  const [showReactionAnim, setShowReactionAnim] = useState(false);
  const [lastReaction, setLastReaction] = useState<string | null>(null);
  const reactionAnimValue = useSharedValue(0);
  // Stories reacted to in this viewing, so the heart stays filled when you come back to one.
  const [lovedIds, setLovedIds] = useState<Set<string>>(() => new Set());

  const reactionAnimStyle = useAnimatedStyle(() => {
    return {
      opacity: reactionAnimValue.value,
      transform: [
        { scale: 0.82 + reactionAnimValue.value * 0.18 },
        { translateY: withTiming(100 - reactionAnimValue.value * 100, { duration: 1500 }) },
      ],
    };
  });

  const onReact = useCallback(
    async (type: string) => {
      if (currentStoryId != null && token && !isOwnStory) {
        setLastReaction(type);
        setShowReactionAnim(true);
        const id = String(currentStoryId);
        setLovedIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
        reactionAnimValue.value = withSequence(
          withTiming(1, { duration: 300 }),
          withDelay(1200, withTiming(0, { duration: 300 }))
        );
        if (!isFillerStory) reactToStory(id, type, token).catch(() => {});
      }
    },
    [currentStoryId, token, isOwnStory, reactionAnimValue, isFillerStory]
  );

  const handleReaction = useCallback(
    (reactionType: (typeof REACTION_TYPES)[number]) => {
      setShowReactionPicker(false);
      onReact(reactionType);
    },
    [onReact]
  );

  const openInsights = useCallback((tab: 'viewers' | 'reactions') => {
    setInsightsTab(tab);
    setIsInsightsOpen(true);
    setIsPaused(true);
    insightsModalRef.current?.present();
  }, []);

  function applyCounts(viewers: number, reactions: number) {
    setOrderedGroups(prevGroups => {
      if (!Array.isArray(prevGroups) || prevGroups.length === 0) return prevGroups;
      return prevGroups.map((group, groupIndex) => {
        if (groupIndex !== currentGroupIndex || !Array.isArray(group?.stories)) return group;
        let changed = false;
        const nextStories = group.stories.map(story => {
          if (String(story?.id) !== String(currentStoryId)) return story;
          const nextViewCount = Math.max(Number(story?.view_count ?? 0) || 0, viewers);
          const nextReactionCount = Math.max(Number(story?.reaction_count ?? 0) || 0, reactions);
          if (nextViewCount === story?.view_count && nextReactionCount === story?.reaction_count) return story;
          changed = true;
          return { ...story, view_count: nextViewCount, reaction_count: nextReactionCount };
        });
        return changed ? { ...group, stories: nextStories } : group;
      });
    });
  }

  const handleInsightsCountsChange = useCallback(
    ({ viewers, reactions }: { viewers: number; reactions: number }) => applyCounts(viewers, reactions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentGroupIndex, currentStoryId],
  );

  // A new story starts its bar from empty.
  useLayoutEffect(() => {
    pausedProgress.current = 0;
    return () => progressAnim.stopAnimation();
  }, [progressAnim]);
  // The bar runs only while the story is really showing: not while opening, held, or still loading.
  const waiting = !contentReady;
  useEffect(() => {
    if (!opened || waiting || closingRef.current) return undefined;
    if (isPaused) {
      stopProgress();
      return undefined;
    }
    runProgressAnimationRef.current();
    return undefined;
  }, [progressAnim, isPaused, opened, waiting, stopProgress]);

  // At the swap the arriving face is in the middle, on top. The real story is put in place under
  // it (turn back to 0) and the face stays, held, until the real picture or video frame is drawn;
  // then it goes in one frame. Both look the same, so nothing jumps, blinks or pops in. Only then
  // do the faces move on to the new person's neighbours (hidden, off the main path).
  useLayoutEffect(() => {
    if (faceGroupIndex === currentGroupIndex) return;
    const arrivedFrom = currentGroupIndex > faceGroupIndex ? -1 : 1;
    cancelAnimation(faceFade);
    faceFade.value = 1;
    holdFace.value = arrivedFrom;
    faceHeldRef.current = true;
    translateX.value = 0;
    const fallback = setTimeout(releaseFace, 1200);
    return () => clearTimeout(fallback);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentGroupIndex]);
  // The faces have moved on (hidden): the next turn may start.
  useLayoutEffect(() => {
    turning.value = 0;
    faceFade.value = 1;
    turningRef.current = false;
    runQueuedTurn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faceGroupIndex, turning, faceFade]);

  // Replies go to a person's chat: not on your own story, a page's story or a filler story.
  const canReply = Boolean(
    !isOwnStory &&
      !isFillerStory &&
      token &&
      currentStory?.userId &&
      currentStoryId != null &&
      currentGroup &&
      (canReplyToGroup ? canReplyToGroup(currentGroup) : true),
  );
  const handleTypingChange = (typing: boolean) => {
    setIsReplying(typing);
    setIsPaused(typing);
    if (typing) setShowReactionPicker(false);
  };

  if (!currentStory) return <View style={StyleSheet.absoluteFill} />;

  return (
    <View style={StyleSheet.absoluteFill}>
      <AnimatedRN.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
      <AnimatedRN.View style={[styles.stage, stageStyle]}>
      {currentStory?.musicUrl && opened && faceGroupIndex === currentGroupIndex ? (
        <StoryMusic
          ref={musicRef}
          key={`${currentGroupIndex}-${currentStoryIndex}-${currentStory?.id ?? ''}`}
          uri={
            currentStory.musicUrl.startsWith('http')
              ? currentStory.musicUrl
              : resolveImageUrl(currentStory.musicUrl) || currentStory.musicUrl
          }
          active={isFocused}
          paused={isPaused}
          muted={isMuted}
          mode={currentStory.type === 'video' ? 'follow' : 'loop'}
          videoPlaying={isVideoReady && !isPaused}
        />
      ) : null}

      <GestureDetector gesture={panGesture}>
        {/* Stays put: on the turning layer itself, a swipe made during a turn would miss it. */}
        <View style={StyleSheet.absoluteFill} collapsable={false}>
        {/* One flat layer for the graphics chip (as the faces are): turning it moves a single picture. */}
        <AnimatedRN.View style={[MAIN_LAYER, animatedContentStyle]} renderToHardwareTextureAndroid>
          {showReactionAnim && (
            <AnimatedRN.View style={[local.reactionAnim, reactionAnimStyle]} pointerEvents="none">
              <FastImage
                source={REACTION_GIF[lastReaction ?? ''] ?? GIF_LOVE_REACT}
                style={reactionGif}
                resizeMode={FastImage.resizeMode.contain}
              />
            </AnimatedRN.View>
          )}

          <View style={[styles.mediaCard, { top: insets.top, bottom: insets.bottom + 72 }]}>
            {stills.map((uri) => (
              <FastImage
                key={uri}
                source={{ uri }}
                style={uri === visibleStill ? mediaFill : UNSEEN_FILL}
                resizeMode={FastImage.resizeMode.contain}
                onLoadEnd={() => onStillLoaded(uri)}
              />
            ))}
            {currentStory && currentStory.type && renderStoryContent(currentStory)}
            <StoryScrim />
            {isSlow ? <ActivityIndicator color="white" size="large" style={StyleSheet.absoluteFill} /> : null}
          </View>

          {/* Touch zones first - left/right tap and long-press pause (below buttons) */}
          <View style={styles.touchOverlay} pointerEvents="box-none">
            <Pressable
              style={styles.touchZone}
              onPress={() => goToPreviousStory()}
              onLongPress={handlePressIn}
              onPressOut={handlePressOut}
            />
            <Pressable
              style={styles.touchZone}
              onPress={() => goToNextStory()}
              onLongPress={handlePressIn}
              onPressOut={handlePressOut}
            />
          </View>

          {/* Overlay - progress bar and top bar (pointerEvents none), buttons on top */}
          <AnimatedRN.View style={[styles.overlay, chromeStyle]} pointerEvents="box-none">
            {postLink && postCard?.key === progressKey ? (
              <View style={[styles.mediaCard, { top: insets.top, bottom: insets.bottom + 72 }]} pointerEvents="box-none">
                <Pressable
                  onPress={() => openPost(postLink.postId)}
                  onLongPress={() => {
                    cardHeldRef.current = true;
                    handlePressIn();
                  }}
                  onPressOut={() => {
                    if (!cardHeldRef.current) return;
                    cardHeldRef.current = false;
                    handlePressOut();
                  }}
                  accessibilityRole="link"
                  accessibilityLabel={t.post_open_hopenity}
                  style={{
                    position: 'absolute',
                    left: postCard.rect.x,
                    top: postCard.rect.y,
                    width: postCard.rect.width,
                    height: postCard.rect.height,
                  }}
                />
              </View>
            ) : null}
            {currentStory?.interactive && currentStoryId != null ? (
              <View style={[styles.mediaCard, { top: insets.top, bottom: insets.bottom + 72 }]} pointerEvents="box-none">
                <ViewerInteractive
                  key={currentStoryId}
                  storyId={currentStoryId}
                  value={currentStory.interactive}
                  height={height - insets.top - insets.bottom - 72}
                  isAuthor={isOwnStory}
                  token={token}
                  onBusy={setIsPaused}
                  onChithi={() => {
                    if (currentStory.chithiTo) onChithi?.(currentStory.chithiTo);
                  }}
                />
              </View>
            ) : null}
            <View style={[styles.progressBarContainer, { marginTop: 10 + insets.top }]} pointerEvents="none">
              {stableStories.map((story, index) => (
                <View key={index} style={styles.progressBarBackground}>
                  <Animated.View
                    // A fresh bar for each state: a natively driven scale would otherwise stick to the old one.
                    key={index === currentStoryIndex ? progressKey : index < currentStoryIndex ? 'done' : 'next'}
                    style={[
                      styles.progressBar,
                      {
                        width: '100%',
                        transformOrigin: 'left',
                        transform: [{ scaleX: getProgressBarScale(index, currentStoryIndex) }],
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
            <View
              style={[styles.topBar, { top: 22 + insets.top, right: isOwnStory ? 156 : 118 }]}
              pointerEvents="box-none"
            >
              <TouchableOpacity
                onPress={() => {
                  if (currentGroup) onOpenAuthor?.(currentGroup);
                }}
                activeOpacity={0.7}
                style={local.author}
              >
                {currentStory?.profile && typeof currentStory.profile === 'string' ? (
                  <FastImage
                    source={{ uri: currentStory.profile }}
                    style={styles.logo}
                    resizeMode={FastImage.resizeMode.cover}
                  />
                ) : (
                  <Image source={DEMO_PROFILE_PIC1} style={styles.logo} resizeMode="cover" />
                )}
                <View style={local.shrink}>
                  <View style={local.nameRow}>
                    <Text numberOfLines={1} style={local.name}>
                      {currentStory?.name ?? ''}
                    </Text>
                    {currentStory?.is_verified && <VerifiedBadge size={14} />}
                    <Text style={local.time}>{currentStory?.time ?? ''}</Text>
                  </View>
                  {currentStory?.musicTitle ? (
                    <View style={local.musicRow}>
                      <StoryIcon name="musical-notes" size={12} color="white" />
                      <Text numberOfLines={1} style={local.musicTitle}>
                        {currentStory.musicTitle}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            </View>
            <View style={[styles.buttonContainer, { top: 22 + insets.top }]}>
              {isOwnStory && (
                <TouchableOpacity
                  onPress={() => {
                    Dialog.alert('Delete Story', 'Are you sure you want to delete this story?', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => {
                          if (!currentStoryId || !token || !currentGroup) return;
                          // Dismiss immediately for instant UX; the screen drops it from the rings and deletes it.
                          requestClose();
                          onDeleteStory?.(currentStoryId, currentGroup);
                        },
                      },
                    ]);
                  }}
                  style={styles.headerButton}
                  accessibilityLabel="Delete story"
                >
                  <StoryIcon name="trash-outline" color="white" size={22} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={toggleSessionMute}
                style={styles.headerButton}
                accessibilityLabel={isMuted ? 'Unmute' : 'Mute'}
              >
                <StoryIcon name={isMuted ? 'volume-mute' : 'volume-high'} color="white" size={22} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => pausePlay()}
                style={styles.headerButton}
                accessibilityLabel={isPaused ? 'Play' : 'Pause'}
              >
                <StoryIcon name={isPaused ? 'play' : 'pause'} color="white" size={22} />
              </TouchableOpacity>
              <TouchableOpacity onPress={requestClose} style={styles.headerButton} accessibilityLabel="Close">
                <StoryIcon name="close" color="white" size={27} />
              </TouchableOpacity>
            </View>

            {/* Bottom bar: reaction for viewers, viewers/reactions for story creator */}
            <View style={[styles.bottomBar, { paddingBottom: 12 + insets.bottom }]} pointerEvents="box-none">
              {isOwnStory && currentStoryId ? (
                <View style={local.insightsRow}>
                  <TouchableOpacity onPress={() => openInsights('viewers')} style={local.insightsPill}>
                    <StoryIcon name="eye-outline" color="white" size={18} />
                    <Text style={local.insightsCount}>{currentStory?.view_count || 0}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => openInsights('reactions')} style={local.insightsPill}>
                    <Image source={GIF_LOVE_REACT} style={local.insightsGif} />
                    <Text style={local.insightsCount}>{currentStory?.reaction_count || 0}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
              {!isOwnStory && !canReply && (
                <>
                  <TouchableOpacity
                    onPress={() => setShowReactionPicker(p => !p)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    style={styles.reactPill}
                  >
                    <Text numberOfLines={1} style={local.reactPillText}>
                      {currentStory?.name ? `React to ${String(currentStory.name).split(' ')[0]}…` : 'React…'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleReaction('LOVE')}
                    accessibilityRole="button"
                    accessibilityLabel="Love"
                    style={styles.heartButton}
                  >
                    {lovedIds.has(String(currentStoryId)) ? (
                      <StoryIcon name="heart" size={28} color="#FF3040" />
                    ) : (
                      <StoryIcon name="heart-outline" size={28} color="white" />
                    )}
                  </TouchableOpacity>
                </>
              )}
            </View>

            {/* While typing, a tap outside only closes the keyboard (it must not skip to the next story). */}
            {isReplying ? <Pressable style={StyleSheet.absoluteFill} onPress={() => Keyboard.dismiss()} /> : null}
            {canReply ? (
              <StoryReplyBar
                key={String(currentStoryId)}
                name={currentStory?.name ?? ''}
                storyId={currentStoryId as number | string}
                targetUserId={String(currentStory?.userId)}
                token={token as string}
                bottomInset={insets.bottom}
                onTypingChange={handleTypingChange}
                onLove={() => handleReaction('LOVE')}
                onMoreReactions={() => setShowReactionPicker(p => !p)}
                loved={lovedIds.has(String(currentStoryId))}
              />
            ) : null}

            {/* Reaction picker */}
            {showReactionPicker && !isOwnStory && (
              <View style={[styles.reactionPicker, { bottom: insets.bottom + 72 }]}>
                {REACTION_TYPES.map(type => (
                  <TouchableOpacity key={type} onPress={() => handleReaction(type)} style={local.reactionOption}>
                    <Image
                      source={REACTION_GIF[type] ?? GIF_LOVE_REACT}
                      style={local.reactionOptionGif}
                      resizeMode="contain"
                    />
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </AnimatedRN.View>

          {isOwnStory ? (
            <StoryInsightsModal
              ref={insightsModalRef}
              storyId={isFillerStory ? undefined : currentStoryId}
              initialTab={insightsTab}
              onClose={() => {
                setIsInsightsOpen(false);
                setIsPaused(false);
              }}
              visible={isInsightsOpen}
              onCountsChange={handleInsightsCountsChange}
              onOpenPerson={onOpenPerson}
            />
          ) : null}
        </AnimatedRN.View>
      {opened && nextFace ? (
        <AnimatedRN.View style={[StyleSheet.absoluteFill, nextFaceStyle]} renderToHardwareTextureAndroid pointerEvents="none">
          <StoryCubeFace story={nextFace.story} storyCount={nextFace.count} topInset={insets.top} bottomInset={insets.bottom} muted={isMuted} own={nextFace.own} reply={nextFace.reply} />
        </AnimatedRN.View>
      ) : null}
      {opened && prevFace ? (
        <AnimatedRN.View style={[StyleSheet.absoluteFill, prevFaceStyle]} renderToHardwareTextureAndroid pointerEvents="none">
          <StoryCubeFace story={prevFace.story} storyCount={prevFace.count} topInset={insets.top} bottomInset={insets.bottom} muted={isMuted} own={prevFace.own} reply={prevFace.reply} />
        </AnimatedRN.View>
      ) : null}
        </View>
      </GestureDetector>
      </AnimatedRN.View>
    </View>
  );
};

// FastImage types its own ImageStyle on RN's FlexStyle, which no longer resolves under RN 0.89's types, so only its
// own keys (border*, backgroundColor, opacity…) are known and a style without one of them is rejected. Plain objects
// carrying a neutral backgroundColor keep the type checker happy without changing the look.
/** styles.backgroundImage without `resizeMode`, which FastImage takes as a prop, not a style. */
const mediaFill = { width: '100%' as const, height: '100%' as const, position: 'absolute' as const, backgroundColor: 'transparent' };
const UNSEEN_FILL = { ...mediaFill, opacity: 0 };
const reactionGif = { width: 100, height: 100, backgroundColor: 'transparent' };

/** Inline styles from Hopenity's StoryComponent, hoisted. CommonTypography sizes: subHeading3 18, semiRegular 14, small 12. */
const local = StyleSheet.create({
  textStory: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  textStoryText: { color: 'white', fontSize: 24, fontWeight: '700', textAlign: 'center' },
  pendingIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  pendingTitle: { color: 'white', fontSize: 18, fontWeight: '700', textAlign: 'center', marginBottom: 10 },
  pendingBody: { color: 'rgba(255,255,255,0.82)', fontSize: 12, textAlign: 'center' },
  reactionAnim: { position: 'absolute', top: height / 2 - 100, left: width / 2 - 50, zIndex: 1000 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  shrink: { flexShrink: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { color: 'white', fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
  time: { color: 'white', opacity: 0.75, fontSize: 13 },
  musicRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  musicTitle: { color: 'white', opacity: 0.85, fontSize: 12.5, flexShrink: 1 },
  insightsRow: { flexDirection: 'row', gap: 12 },
  insightsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 20,
  },
  insightsGif: { width: 18, height: 18 },
  insightsCount: { color: 'white', fontSize: 14 },
  reactPillText: { color: 'white', fontSize: 15 },
  reactionOption: { padding: 4 },
  reactionOptionGif: { width: 36, height: 36 },
});

export default StoryComponent;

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
import { useIsFocused } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import AnimatedRN, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Video from 'react-native-video';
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
import { ParallelAudio } from '../shared/ParallelAudio';
import { StoryIcon } from '../shared/StoryIcon';
import type { StoryViewerGroup } from './storyGroups';
import styles from './styles';
import { StoryInsightsModal } from './StoryInsightsModal';
import { StoryReplyBar } from './StoryReplyBar';

import { Dialog } from '../../AppDialog';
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
const SWIPE_DOWN_THRESHOLD = 80;

const REACTION_TYPES = ['LOVE', 'VICTORY', 'WOW', 'CARE', 'HAHA', 'ANGRY', 'SAD'] as const;

const StoryComponent: React.FC<StoryProp> = ({
  onFinishStory,
  storyGroups = [],
  initialGroupIndex = 0,
  token,
  canReplyToGroup,
  onOpenAuthor,
  onOpenPerson,
  onChithi,
  onDeleteStory,
}) => {
  const insets = useSafeAreaInsets();

  // Ordered groups: viewed groups move to end
  const [orderedGroups, setOrderedGroups] = useState<StoryViewerGroup[]>(() =>
    Array.isArray(storyGroups) && storyGroups.length > 0 ? [...storyGroups] : [],
  );
  const [currentGroupIndex, setCurrentGroupIndex] = useState(
    Math.max(0, Math.min(initialGroupIndex, (storyGroups?.length ?? 1) - 1)),
  );
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  // Opacity used for cross-dissolve between story groups — fades to 0 while the JS
  // thread updates state, then fades back to 1 once the new content is mounted.
  const groupTransitionOpacity = useSharedValue(1);
  // -1 = incoming from left (going back), +1 = incoming from right (going forward).
  const transitionDir = useSharedValue<1 | -1>(1);

  // Sync when storyGroups prop changes
  useEffect(() => {
    if (Array.isArray(storyGroups) && storyGroups.length > 0) {
      setOrderedGroups([...storyGroups]);
      setCurrentGroupIndex(Math.max(0, Math.min(initialGroupIndex, storyGroups.length - 1)));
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
  const progressAnim = useRef(new Animated.Value(0)).current;
  const pausedProgress = useRef(0);
  const [isPaused, setIsPaused] = useState(false);
  const pausedByBlurRef = useRef(false);
  const currentStory = stableStories[currentStoryIndex];
  const [isMuted, toggleSessionMute] = useSessionMuted();
  // Position of the current story's video, for the music that plays beside it.
  const [storyVideoTime, setStoryVideoTime] = useState(0);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [, setWentBack] = useState(0);
  const storyDurationRef = useRef(6000);
  const videoRef = useRef(null);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const insightsModalRef = useRef<BottomSheetModal>(null);
  const [insightsTab, setInsightsTab] = useState<'viewers' | 'reactions'>('viewers');
  const [isInsightsOpen, setIsInsightsOpen] = useState(false);

  const currentGroup = orderedGroups[currentGroupIndex];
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

  // Pause story when screen loses focus (e.g. navigating away), resume when returning — but only if we paused it.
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

  // Story music is played by <ParallelAudio> (rendered below), on the video's clock for a video story and looping
  // for a photo / text story. It holds when the story is held and continues from the same second when released.
  useEffect(() => {
    setStoryVideoTime(0);
  }, [currentGroupIndex, currentStoryIndex, currentStory?.id]);

  const advanceToGroup = useCallback(
    (nextIdx: number) => {
      if (nextIdx >= orderedGroups.length) {
        // No more groups — close the viewer.
        onFinishStory();
        return;
      }
      transitionDir.value = 1; // new content slides in from the right
      setCurrentGroupIndex(nextIdx);
      setCurrentStoryIndex(0);
      progressAnim.setValue(0);
      pausedProgress.current = 0;
    },
    [orderedGroups.length, onFinishStory, progressAnim, transitionDir],
  );

  const goToNextGroup = useCallback(() => {
    advanceToGroup(currentGroupIndex + 1);
  }, [advanceToGroup, currentGroupIndex]);

  const goToPreviousGroup = useCallback(() => {
    if (currentGroupIndex > 0) {
      transitionDir.value = -1; // new content slides in from the left
      setCurrentGroupIndex(i => i - 1);
      setCurrentStoryIndex(0);
      progressAnim.setValue(0);
      pausedProgress.current = 0;
    }
  }, [currentGroupIndex, transitionDir, progressAnim]);

  useEffect(() => {
    setIsVideoReady(false);
  }, [currentGroupIndex, currentStoryIndex, currentStory?.id, currentStory?.type]);

  const renderStoryContent = (story: ViewerStory) => {
    if (!story) return null;
    const hasMusic = !!story.musicUrl;

    switch (story.type) {
      case 'image': {
        const imgSrc = story.image?.uri ? story.image : null;
        if (imgSrc && typeof imgSrc.uri === 'string') {
          return (
            <FastImage source={imgSrc} style={mediaFill} resizeMode={FastImage.resizeMode.contain} />
          );
        }
        return null;
      }
      case 'video': {
        const videoUri = story.video?.uri ?? '';
        const videoPoster =
          typeof story.thumbnail === 'string' && story.thumbnail.trim()
            ? resolveImageUrl(story.thumbnail) || story.thumbnail
            : undefined;
        const isLegacyAndroidDevice = Platform.OS === 'android' && Number(Platform.Version) <= 28;
        return (
          <View style={styles.backgroundImage}>
            <Video
              ref={videoRef}
              source={{
                uri: videoUri,
                bufferConfig: isLegacyAndroidDevice
                  ? {
                      minBufferMs: 2000,
                      maxBufferMs: 8000,
                      bufferForPlaybackMs: 500,
                      bufferForPlaybackAfterRebufferMs: 1000,
                      cacheSizeMB: 20,
                    }
                  : {
                      minBufferMs: 2000,
                      maxBufferMs: 8000,
                      bufferForPlaybackMs: 250,
                      bufferForPlaybackAfterRebufferMs: 500,
                      cacheSizeMB: 50,
                    },
              }}
              resizeMode="contain"
              style={styles.backgroundImage}
              paused={isPaused}
              muted={isMuted || hasMusic || Boolean(story.musicBlocked)}
              shutterColor="black"
              poster={videoPoster ? { source: { uri: videoPoster }, resizeMode: 'contain' } : undefined}
              ignoreSilentSwitch="ignore"
              onLoadStart={() => setIsVideoReady(false)}
              onLoad={data => {
                setIsVideoReady(true);
                const nextDurationMs = Math.max(500, Number(data?.duration ?? 0) * 1000);
                storyDurationRef.current = Number.isFinite(nextDurationMs) ? nextDurationMs : 6000;

                if (!isPaused) {
                  progressAnim.stopAnimation(value => {
                    pausedProgress.current = Number.isFinite(value) ? value : pausedProgress.current;
                    runProgressAnimationRef.current();
                  });
                }
              }}
              onProgress={progress => {
                // Only a story with music needs the video's clock; rounded so an unchanged position does not re-render.
                if (hasMusic && typeof progress?.currentTime === 'number') {
                  setStoryVideoTime(Math.round(progress.currentTime * 10) / 10);
                }
              }}
              onError={() => setIsVideoReady(true)}
            />
            {!isVideoReady && (
              <View style={local.videoCover}>
                {videoPoster ? (
                  <FastImage
                    source={{ uri: String(videoPoster) }}
                    style={mediaFill}
                    resizeMode={FastImage.resizeMode.contain}
                  />
                ) : null}
              </View>
            )}
          </View>
        );
      }
      case 'text':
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
    if (currentStoryIndex < stableStories.length - 1) {
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: 3,
        useNativeDriver: false,
      }).start(() => {
        pausedProgress.current = 0;
        setCurrentStoryIndex(i => i + 1);
        progressAnim.setValue(0);
      });
    } else {
      // Last story in group — advance to next group (or close if no more groups).
      setWentBack(0);
      goToNextGroup();
    }
  }, [currentStoryIndex, stableStories.length, goToNextGroup, progressAnim]);

  const runProgressAnimation = useCallback(() => {
    // Dynamic duration based on story type (text/image: 6s, video: actual duration)
    const duration =
      currentStory?.type === 'image' || currentStory?.type === 'text' ? 6000 : storyDurationRef.current;

    progressAnim.setValue(pausedProgress.current);
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: (1 - pausedProgress.current) * duration,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        goToNextStory();
      }
    });
  }, [currentStory?.type, goToNextStory, progressAnim]);

  const runProgressAnimationRef = useRef(runProgressAnimation);

  useEffect(() => {
    runProgressAnimationRef.current = runProgressAnimation;
  }, [runProgressAnimation]);

  const getProgressBarWidth = (storyIndex: number, currentIndex: number) => {
    if (currentIndex > storyIndex) {
      return '100%';
    } // this is when the Story has been viewed
    if (currentIndex === storyIndex) {
      return progressAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ['0%', '100%'], // this is when the story is being viewed
      });
    }
    return '0%'; // this is when the Story has not been viewed yet
  };

  const goToPreviousStory = useCallback(() => {
    if (isPaused) setIsPaused(false);
    pausedProgress.current = 0;
    progressAnim.setValue(0);
    if (currentStoryIndex === 0) {
      if (currentGroupIndex > 0) {
        goToPreviousGroup();
      } else {
        setWentBack(w => w + 1);
        runProgressAnimationRef.current();
      }
    } else {
      setCurrentStoryIndex(i => i - 1);
    }
  }, [currentStoryIndex, currentGroupIndex, goToPreviousGroup, isPaused, progressAnim]);

  const handlePressIn = () => {
    // for pause if user holds the screen
    setIsPaused(true);
  };

  const handlePressOut = () => {
    // for pause if user releases the held screen
    setIsPaused(false);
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

  const handleSwipeDown = useCallback(() => {
    onFinishStory();
  }, [onFinishStory]);

  const panGesture = Gesture.Pan()
    .activeOffsetX([-25, 25])
    .activeOffsetY([-25, 25])
    .onUpdate(e => {
      const tx = e.translationX;
      const ty = e.translationY;
      // Prefer vertical for close, horizontal for prev/next
      if (Math.abs(ty) > Math.abs(tx) && ty > 0) {
        translateY.value = ty;
        translateX.value = 0;
      } else {
        translateX.value = tx;
        translateY.value = 0;
      }
    })
    .onEnd(e => {
      const tx = translateX.value;
      const ty = translateY.value;
      const vx = e.velocityX;
      const vy = e.velocityY;

      // Swipe down to close
      if (ty > SWIPE_DOWN_THRESHOLD || vy > 400) {
        translateY.value = withTiming(height, { duration: 200 }, finished => {
          if (finished) {
            runOnJS(handleSwipeDown)();
          }
        });
        translateX.value = withTiming(0, { duration: 180 });
        return;
      }

      // Horizontal swipe: cross-dissolve instead of slide-then-snap (no black flash between people).
      if (tx < -SWIPE_THRESHOLD || vx < -300) {
        // Swiping left → going to previous person → new content comes from the left.
        transitionDir.value = -1;
        translateX.value = withTiming(0, { duration: 80 });
        groupTransitionOpacity.value = withTiming(0, { duration: 120 }, finished => {
          if (finished) runOnJS(handleSwipeToPrev)();
        });
      } else if (tx > SWIPE_THRESHOLD || vx > 300) {
        // Swiping right → going to next person → new content comes from the right.
        transitionDir.value = 1;
        translateX.value = withTiming(0, { duration: 80 });
        groupTransitionOpacity.value = withTiming(0, { duration: 120 }, finished => {
          if (finished) runOnJS(handleSwipeToNext)();
        });
      } else {
        translateX.value = withTiming(0, { duration: 160 });
        translateY.value = withTiming(0, { duration: 160 });
      }
    });

  const animatedContentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { translateY: translateY.value }],
    opacity: groupTransitionOpacity.value,
  }));

  const pausePlay = () => {
    setIsPaused(p => !p);
  };

  const [showReactionAnim, setShowReactionAnim] = useState(false);
  const [lastReaction, setLastReaction] = useState<string | null>(null);
  const reactionAnimValue = useSharedValue(0);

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
        reactionAnimValue.value = withSequence(
          withTiming(1, { duration: 300 }),
          withDelay(1200, withTiming(0, { duration: 300 })),
        );
        if (!isFillerStory) reactToStory(String(currentStoryId), type, token).catch(() => {});
      }
    },
    [currentStoryId, token, isOwnStory, reactionAnimValue, isFillerStory],
  );

  const handleReaction = useCallback(
    (reactionType: (typeof REACTION_TYPES)[number]) => {
      setShowReactionPicker(false);
      onReact(reactionType);
    },
    [onReact],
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

  useEffect(() => {
    if (!isPaused) {
      runProgressAnimationRef.current();
    } else {
      progressAnim.stopAnimation(value => {
        pausedProgress.current = value;
      });
    }
  }, [currentStoryIndex, isPaused, progressAnim]);

  // After a group transition the content is invisible (opacity=0). Once React has rendered the new group, slide it
  // in from the correct direction and fade it up.
  useEffect(() => {
    translateX.value = transitionDir.value * width * 0.18;
    groupTransitionOpacity.value = withTiming(1, { duration: 260 });
    translateX.value = withTiming(0, {
      duration: 300,
      easing: Easing.out(Easing.cubic),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentGroupIndex]);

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

  if (!currentStory) return <View style={styles.safeArea} />;

  return (
    <View style={styles.safeArea}>
      {currentStory?.musicUrl ? (
        <ParallelAudio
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
          videoTime={storyVideoTime}
          videoPlaying={isVideoReady && !isPaused}
        />
      ) : null}

      <GestureDetector gesture={panGesture}>
        <AnimatedRN.View style={[styles.container, animatedContentStyle]}>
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
            {currentStory && currentStory.type && renderStoryContent(currentStory)}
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
          <View style={styles.overlay} pointerEvents="box-none">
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
                    style={[
                      styles.progressBar,
                      {
                        width: getProgressBarWidth(index, currentStoryIndex),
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
                          onFinishStory();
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
              <TouchableOpacity onPress={() => onFinishStory()} style={styles.headerButton} accessibilityLabel="Close">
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
                    <StoryIcon name="heart-outline" size={28} color="white" />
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
          </View>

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
        </AnimatedRN.View>
      </GestureDetector>
    </View>
  );
};

// FastImage types its own ImageStyle on RN's FlexStyle, which no longer resolves under RN 0.89's types, so only its
// own keys (border*, backgroundColor, opacity…) are known and a style without one of them is rejected. Plain objects
// carrying a neutral backgroundColor keep the type checker happy without changing the look.
/** styles.backgroundImage without `resizeMode`, which FastImage takes as a prop, not a style. */
const mediaFill = { width: '100%' as const, height: '100%' as const, position: 'absolute' as const, backgroundColor: 'transparent' };
const reactionGif = { width: 100, height: 100, backgroundColor: 'transparent' };

/** Inline styles from Hopenity's StoryComponent, hoisted. CommonTypography sizes: subHeading3 18, semiRegular 14, small 12. */
const local = StyleSheet.create({
  videoCover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'black' },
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

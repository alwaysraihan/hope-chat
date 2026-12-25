/**
 * Story composer: a port of Hopenity's CreateStoryScreen (Home/CreateStory), with its pieces under
 * src/components/story/create. Opens on the camera screen (system camera, no live viewfinder in HopeChat), then a
 * photo / video / collage / text story with text, stickers, drawing, an interactive sticker and music.
 *
 * HopeChat's data flow is kept: the story is posted here (POST /api/v1/stories with the auth token from redux), then
 * emitStoryPosted() hands the new ring to the rails and the screen closes. Left out: Flick ("share a Flick to
 * story"), Hopenity's background upload service and client-side compression, Circle visibility.
 */
import { reportPickerError } from '../utils/permissions';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextStyle,
  useWindowDimensions,
  View,
} from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { KeyboardAvoidingView, KeyboardController } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Video, { type VideoRef } from 'react-native-video';
import { captureRef } from 'react-native-view-shot';
import { ScreenBars } from '../ui/ScreenBars';
import { MAX_COLLAGE_PHOTOS } from '../components/story/create/collageLayouts';
import {
  StoryCollageEditor,
  StorySinglePhotoEditor,
  type CollagePhoto,
  type StoryCollageHandle,
} from '../components/story/create/StoryCollageComposer';
import { StoryCamera, type StoryMode } from '../components/story/create/StoryCamera';
import { PostLinkHint } from '../components/story/create/PostLinkHint';
import {
  DestinationBar,
  GlassButton,
  MusicChip,
  STORY_PINK,
  type StoryVisibility,
} from '../components/story/create/StoryChrome';
import { DrawTools, TextEditor } from '../components/story/create/overlay/EditorTools';
import { StickerSheet } from '../components/story/create/overlay/StickerSheet';
import { OverlayBin, StoryOverlayLayer } from '../components/story/create/overlay/StoryOverlayLayer';
import {
  useStoryOverlays,
  type Overlay,
  type OverlayContent,
} from '../components/story/create/overlay/useStoryOverlays';
import {
  EditableInteractive,
  finishedInteractive,
  newInteractive,
} from '../components/story/shared/InteractiveSticker';
import { MusicPickerSheet } from '../components/story/shared/MusicPickerSheet';
import { StoryIcon } from '../components/story/shared/StoryIcon';
import type { StoryRing, StorySlide } from '../data/storyFeedCache';
import { useAppSelector } from '../hooks/redux';
import { useT } from '../hooks/useT';
import {
  selectActivePage,
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import { emitStoryPosted } from '../services/story/storyEvents';
import {
  createStory,
  DEFAULT_MUSIC_IMAGE,
  fetchMusicList,
  fetchStoryInteractiveEnabled,
  mapMusicItemToDisplay,
  type StoryInteractive,
} from '../services/story/storyHopenityApi';
import type { RootStackNavigatorParamList } from '../types/navigators';

import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'CreateStory'>;

const STORY_BACKGROUND_OPTIONS: Array<{ bgColor: string; textColor: string }> = [
  { bgColor: '#0084FF', textColor: 'white' },
  { bgColor: '#00C2FF', textColor: 'white' },
  { bgColor: '#74B9FF', textColor: 'white' },
  { bgColor: '#0984E3', textColor: 'white' },
  { bgColor: '#00B894', textColor: 'white' },
  { bgColor: '#00D084', textColor: 'white' },
  { bgColor: '#00CEC9', textColor: 'white' },
  { bgColor: '#81ECEC', textColor: 'black' },
  { bgColor: '#55EFC4', textColor: 'black' },
  { bgColor: '#A8E6CF', textColor: 'black' },
  { bgColor: '#6C5CE7', textColor: 'white' },
  { bgColor: '#A29BFE', textColor: 'white' },
  { bgColor: '#5F27CD', textColor: 'white' },
  { bgColor: '#FD79A8', textColor: 'white' },
  { bgColor: '#E84393', textColor: 'white' },
  { bgColor: '#FF7675', textColor: 'white' },
  { bgColor: '#E17055', textColor: 'white' },
  { bgColor: '#D63031', textColor: 'white' },
  { bgColor: '#FDCB6E', textColor: 'black' },
  { bgColor: '#F39C12', textColor: 'white' },
  { bgColor: '#FFEAA7', textColor: 'black' },
  { bgColor: '#E67E22', textColor: 'white' },
  { bgColor: '#FAB1A0', textColor: 'black' },
  { bgColor: '#2D3436', textColor: 'white' },
  { bgColor: '#2C3E50', textColor: 'white' },
  { bgColor: '#1E272E', textColor: 'white' },
  { bgColor: '#636E72', textColor: 'white' },
  { bgColor: '#B2BEC3', textColor: 'black' },
  { bgColor: '#DFE6E9', textColor: 'black' },
];
const MAX_STORY_VIDEO_DURATION_SECONDS = 120;

type TextFont = 'classic' | 'bold' | 'hand' | 'mono' | 'bangla';

/** Fonts of a text story. Anything but Classic is posted as a picture, so viewers see the same letters. */
const TEXT_FONTS: Array<{ key: TextFont; label: string }> = [
  { key: 'classic', label: 'Classic' },
  { key: 'bold', label: 'Bold' },
  { key: 'hand', label: 'Hand' },
  { key: 'mono', label: 'Mono' },
  { key: 'bangla', label: 'বাংলা' },
];

function textFontStyle(font: TextFont, text: string): TextStyle {
  switch (font) {
    case 'bold':
      return { fontWeight: '900' };
    case 'hand':
      // Caveat has no Bangla letters; Galada is the app's Bangla hand.
      return { fontFamily: /[\u0980-\u09FF]/.test(text) ? 'Galada-Regular' : 'Caveat-Regular', fontWeight: 'normal', fontSize: 36, lineHeight: 50 };
    case 'mono':
      return { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 26 };
    case 'bangla':
      return { fontFamily: 'Atma-SemiBold', fontWeight: 'normal', fontSize: 32, lineHeight: 48 };
    default:
      return {};
  }
}

type CreateStoryMedia = {
  path: string;
  originalPath?: string;
  type: 'image' | 'video';
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
};

type MusicDisplay = {
  id?: number | string;
  audio: string;
  title: string;
  cover: string;
  timeFrame: string;
  duration?: number;
};

/** Parse timeFrame "M:SS" or "M:SS" to seconds (like web) */
function parseTimeFrameToSeconds(tf: string): number | undefined {
  if (!tf || typeof tf !== 'string') return undefined;
  const parts = tf.trim().split(':');
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10);
    const s = parseInt(parts[1], 10);
    if (!isNaN(m) && !isNaN(s)) return m * 60 + s;
  }
  const n = parseInt(tf, 10);
  return !isNaN(n) ? n : undefined;
}

function normalizePickedFileName(fileName?: string | null, fallbackPrefix = 'story'): string {
  const normalized = typeof fileName === 'string' ? fileName.trim() : '';
  if (normalized.length > 0) return normalized;
  return `${fallbackPrefix}_${Date.now()}`;
}
const CreateStoryScreen: React.FC<Props> = ({ navigation, route }) => {
  const t = useT();
  const insets = useSafeAreaInsets();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const activePage = useAppSelector(selectActivePage);
  const isPageMode = !!activePage;
  const pageId = activePage?.id ?? null;

  // HopeChat's profile does not carry the private flag: every account may post publicly.
  const isPrivateProfile = false;
  const userImage = activePage?.image ?? profile?.avatarUrl ?? undefined;
  const [media, setMedia] = useState<CreateStoryMedia | null>(null);
  // Several photos picked at once: arranged in the collage composer, then posted as ONE photo.
  const [collage, setCollage] = useState<CollagePhoto[] | null>(null);
  const collageRef = useRef<StoryCollageHandle>(null);
  // The row of collage layouts stays tucked behind its button on the right.
  const [layoutsOpen, setLayoutsOpen] = useState(false);
  const [videoIsPortrait, setVideoIsPortrait] = useState(true);
  // One photo: drag / zoom it; what is framed is saved when posting.
  const singlePhotoRef = useRef<StoryCollageHandle>(null);
  const [previewArea, setPreviewArea] = useState<{ w: number; h: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [backgroundMode, setBackgroundMode] = useState(false);
  const [currentBackgroundColor, setCurrentBackgroundColor] = useState<{
    bgColor: string;
    textColor: string;
  } | null>(null);
  const [isVideoPreviewPaused, setIsVideoPreviewPaused] = useState(false);
  const [caption, setCaption] = useState('');
  const [textFont, setTextFont] = useState<TextFont>('classic');
  // Preparing the picture takes a moment; a second tap on send in that time must not post twice.
  const sendingRef = useRef(false);
  // Stickers, text and drawing on top of the story, and the tool that is open.
  const overlays = useStoryOverlays();
  const [stickersOpen, setStickersOpen] = useState(false);
  // The poll / question / Chithi card. It is not drawn into the picture: viewers tap it.
  const [interactive, setInteractive] = useState<StoryInteractive | null>(null);
  const [stageHeight, setStageHeight] = useState(0);
  const [interactiveAllowed, setInteractiveAllowed] = useState(false);
  useEffect(() => {
    let alive = true;
    void fetchStoryInteractiveEnabled().then(on => {
      if (alive) setInteractiveAllowed(on);
    });
    return () => {
      alive = false;
    };
  }, []);
  const [textEditing, setTextEditing] = useState<{ item?: Overlay } | null>(null);
  const [drawing, setDrawing] = useState<{ color: string; width: number } | null>(null);
  const textCanvasRef = useRef<ComponentRef<typeof View>>(null);
  const { height: screenHeight } = useWindowDimensions();
  const canPost =
    !!media ||
    !!collage ||
    (backgroundMode && (caption.trim().length > 0 || overlays.hasAny || !!finishedInteractive(interactive)));
  const [visibility, setVisibility] = useState<StoryVisibility>(isPrivateProfile ? 'FRIENDS' : 'PUBLIC');
  const [selectedMusic, setSelectedMusic] = useState<MusicDisplay | null>(null);

  const previewUri = media?.path ?? '';

  useEffect(() => {
    setIsVideoPreviewPaused(media?.type === 'video' ? false : true);
  }, [media?.path, media?.type]);

  const [musicOpen, setMusicOpen] = useState(false);
  const openMusicSheet = useCallback(() => setMusicOpen(true), []);

  // A photo story with no music gets a random track from the admin's pinned trending list (never the rest of the
  // library). The person can change or remove it with the music button.
  const autoPickTrending = useCallback(async () => {
    try {
      const res = await fetchMusicList({ limit: 15, offset: 0 }, token ?? null);
      const raw = (((res as any)?.responseObject?.music ?? (res as any)?.responseObject ?? []) as any[]).filter(
        m => (m.audio || m.audio_url) && m.trending_rank != null && Number(m.trending_rank) > 0,
      );
      if (!raw.length) return;
      const m = raw[Math.floor(Math.random() * raw.length)];
      const d = mapMusicItemToDisplay(m, DEFAULT_MUSIC_IMAGE);
      const duration = typeof m.duration === 'number' ? m.duration : parseTimeFrameToSeconds(d.timeFrame);
      setSelectedMusic(cur => cur ?? { ...d, id: m.id, duration });
    } catch {
      // no music is fine
    }
  }, [token]);

  // Like Facebook: the chosen track plays (looping) while you compose and edit the story. It stops when you post,
  // remove the music or leave the screen. On a video story the track replaces the video's own sound, pauses with it
  // and restarts when it loops.
  const isScreenFocused = useIsFocused();
  const composerAudio = selectedMusic?.audio ? String(selectedMusic.audio) : null;
  const composerAudioRef = useRef<VideoRef>(null);
  const shouldPlayComposerMusic =
    !!composerAudio &&
    isScreenFocused &&
    !musicOpen &&
    (!!collage || media?.type === 'image' || backgroundMode || (media?.type === 'video' && !isVideoPreviewPaused));

  const handleCapture = useCallback(
    (path: string) => {
      overlays.clear();
      setCollage(null);
      setMedia({
        path,
        originalPath: path,
        type: 'image',
        mimeType: 'image/jpeg',
        fileName: `story_${Date.now()}.jpg`,
      });
      void autoPickTrending();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [autoPickTrending, overlays.clear],
  );

  const handleGallery = useCallback(
    async (mediaType: 'mixed' | 'photo' = 'mixed') => {
      try {
        const response = await launchImageLibrary({
          mediaType,
          selectionLimit: MAX_COLLAGE_PHOTOS,
          includeExtra: true,
          // A sheet keeps the picker below the status bar, which is light here.
          presentationStyle: 'pageSheet',
        });
        if (response.didCancel || reportPickerError('photos', response)) return;

        const assets = response.assets ?? [];
        const photos = assets.filter(a => a.uri && !a.type?.startsWith('video/'));
        if (assets.length > 1) {
          if (photos.length < 2) {
            Dialog.alert('Pick photos', 'To make a collage, choose two or more photos. Videos are posted one at a time.');
            return;
          }
          if (photos.length < assets.length)
            Dialog.alert('Photos only', 'Videos were left out: a collage is made from photos.');
          overlays.clear();
          setMedia(null);
          setBackgroundMode(false);
          setLayoutsOpen(false);
          setCollage(photos.map(a => ({ uri: a.uri as string, width: a.width, height: a.height })));
          void autoPickTrending();
          return;
        }

        const item = assets[0];
        if (!item?.uri) return;

        const isVideo = item.type?.startsWith('video/') ?? false;
        const durationSeconds = typeof item.duration === 'number' ? item.duration : 0;
        if (isVideo && durationSeconds > MAX_STORY_VIDEO_DURATION_SECONDS) {
          Dialog.alert('Video too long', 'Story videos can be up to 2 minutes long.');
          return;
        }

        const nextMedia: CreateStoryMedia = {
          path: item.uri,
          originalPath: item.uri,
          type: isVideo ? 'video' : 'image',
          mimeType: item.type,
          fileName: normalizePickedFileName(item.fileName, isVideo ? 'story_video' : 'story_image'),
          fileSize: typeof item.fileSize === 'number' ? item.fileSize : undefined,
        };

        overlays.clear();
        setCollage(null);
        setBackgroundMode(false);
        setMedia(nextMedia);
        if (!isVideo) void autoPickTrending();
      } catch {
        // User cancelled
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [autoPickTrending, overlays.clear],
  );

  // A picture handed in by another screen (e.g. a Chithi card): used as the photo, the same as a picked one.
  const initialImageUri = route?.params?.initialImageUri;
  const preloaded = useRef<string | null>(null);
  useEffect(() => {
    if (!initialImageUri || preloaded.current === initialImageUri) return;
    preloaded.current = initialImageUri;
    const uri = initialImageUri.startsWith('/') ? `file://${initialImageUri}` : initialImageUri;
    overlays.clear();
    setCollage(null);
    setBackgroundMode(false);
    setMedia({ path: uri, originalPath: uri, type: 'image', mimeType: 'image/png', fileName: `chithi_${Date.now()}.png` });
    void autoPickTrending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialImageUri]);

  const handleRemove = useCallback(() => {
    setIsVideoPreviewPaused(false);
    setCollage(null);
    setMedia(null);
  }, []);

  const stopComposerPlayback = useCallback(() => {
    setIsVideoPreviewPaused(true);
  }, []);

  /** The story as the rails show it until the feed catches up (HopeChat's emitStoryPosted handoff). */
  const announcePosted = useCallback(
    (serverStory: any, slide: Omit<StorySlide, 'id' | 'expiresAt' | 'isViewed'>) => {
      const authorId = isPageMode ? String(activePage!.id) : String(profile?.userId ?? '');
      const story = serverStory?.story ?? serverStory;
      const ring: StoryRing = {
        id: `${isPageMode ? 'page' : 'user'}_${authorId || Date.now()}`,
        name: activePage?.name ?? profile?.displayName ?? 'Your story',
        avatarUri: userImage ?? undefined,
        isPage: isPageMode,
        authorId: authorId || undefined,
        authorPublicId: authorId || undefined,
        isVerified: !isPageMode && !!profile?.isVerified,
        slides: [
          {
            ...slide,
            id: story?.id != null ? String(story.id) : `local_${Date.now()}`,
            expiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
            isViewed: false,
            createdAt: new Date().toISOString(),
            musicUrl: selectedMusic?.audio ?? null,
            music: selectedMusic
              ? { id: selectedMusic.id, title: selectedMusic.title, audio_url: selectedMusic.audio }
              : null,
            interactive: finishedInteractive(interactive),
          },
        ],
      };
      emitStoryPosted(ring);
    },
    [activePage, interactive, isPageMode, profile, selectedMusic, userImage],
  );

  const shareStory = useCallback(async () => {
    const authToken = token;
    if (!authToken) {
      Dialog.alert('Sign in required', 'Please sign in to create a story.');
      return;
    }
    const musicFields = {
      ...(selectedMusic?.id != null && { musicId: selectedMusic.id }),
      ...(selectedMusic?.audio && selectedMusic?.id == null && { musicUrl: selectedMusic.audio }),
    };

    // For TEXT stories. With stickers or drawing on it, a text story is posted as the picture of it (below).
    if (backgroundMode && !overlays.hasAny && textFont === 'classic' && caption.trim().length > 0) {
      const bg = currentBackgroundColor?.bgColor ?? '#0084FF';
      const res = await createStory(
        {
          type: 'TEXT',
          content: caption.trim(),
          backgroundColor: bg,
          visibility,
          interactive: finishedInteractive(interactive),
          ...musicFields,
          ...(selectedMusic?.duration != null &&
            selectedMusic.duration > 0 && { duration: selectedMusic.duration * 1000 }),
          ...(pageId != null ? { pageId } : {}),
        },
        authToken,
      );
      if (!res.success) {
        Dialog.alert(t.failed, t.story_failed);
        return;
      }
      announcePosted(res.responseObject, {
        uri: '',
        type: 'text',
        text: caption.trim(),
        backgroundColor: bg,
        durationMs: 5000,
      });
      stopComposerPlayback();
      navigation.goBack();
      return;
    }

    let shareMedia = media;
    if (backgroundMode) {
      // Wait for the keyboard to close and the canvas to grow back, or the picture is only as tall as what was left above it.
      if (KeyboardController.isVisible()) {
        await KeyboardController.dismiss();
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        await new Promise<void>(resolve => setTimeout(resolve, 60));
      }
      const uri = await captureRef(textCanvasRef, {
        format: 'jpg',
        quality: 0.92,
        result: 'tmpfile',
      }).catch(() => null);
      if (!uri) {
        Dialog.alert('Story', 'Could not prepare your story. Please try again.');
        return;
      }
      shareMedia = {
        path: uri,
        originalPath: uri,
        type: 'image',
        mimeType: 'image/jpeg',
        fileName: `story_text_${Date.now()}.jpg`,
      };
    } else if (!collage && media?.type === 'image' && singlePhotoRef.current) {
      // The photo as framed (moved / zoomed). If that fails, the original photo still goes up.
      const framed = await singlePhotoRef.current.capture().catch(() => null);
      if (!framed && overlays.hasAny) {
        Dialog.alert('Story', 'Could not add your stickers to the photo. Please try again.');
        return;
      }
      if (framed) {
        shareMedia = {
          ...media,
          path: framed,
          originalPath: framed,
          mimeType: 'image/jpeg',
          fileName: `story_${Date.now()}.jpg`,
        };
      }
    }
    if (collage) {
      const uri = await collageRef.current?.capture().catch(() => null);
      if (!uri) {
        Dialog.alert('Story', 'Could not prepare your layout. Please try again.');
        return;
      }
      shareMedia = {
        path: uri,
        originalPath: uri,
        type: 'image',
        mimeType: 'image/jpeg',
        fileName: `story_collage_${Date.now()}.jpg`,
      };
    }
    if (!shareMedia) return;
    const rawPath = (shareMedia.path ?? '').trim();
    if (!rawPath) {
      Dialog.alert('Error', 'No media to share');
      return;
    }

    const res = await createStory(
      {
        type: shareMedia.type === 'video' ? 'VIDEO' : 'PHOTO',
        path: rawPath,
        mimeType: shareMedia.mimeType,
        fileName: shareMedia.fileName,
        visibility,
        interactive: finishedInteractive(interactive),
        ...musicFields,
        ...(shareMedia.type === 'image' &&
          selectedMusic?.duration != null &&
          selectedMusic.duration > 0 && { duration: selectedMusic.duration * 1000 }),
        ...(pageId != null ? { pageId } : {}),
      },
      authToken,
    );
    if (!res.success) {
      Dialog.alert(t.failed, t.story_failed);
      return;
    }
    const localUri = /^[a-z][a-z0-9+.-]*:/i.test(rawPath) ? rawPath : `file://${rawPath}`;
    announcePosted(res.responseObject, {
      uri: localUri,
      thumbUri: shareMedia.type === 'video' ? null : localUri,
      type: shareMedia.type === 'video' ? 'video' : 'image',
      durationMs: shareMedia.type === 'video' ? 15000 : 5000,
    });
    stopComposerPlayback();
    navigation.goBack();
  }, [
    token,
    selectedMusic,
    backgroundMode,
    overlays.hasAny,
    textFont,
    caption,
    currentBackgroundColor,
    visibility,
    interactive,
    pageId,
    announcePosted,
    stopComposerPlayback,
    navigation,
    media,
    collage,
    t.failed,
    t.story_failed,
  ]);

  const handleShare = useCallback(async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setUploading(true);
    try {
      await shareStory();
    } finally {
      sendingRef.current = false;
      setUploading(false);
    }
  }, [shareStory]);

  const handleClose = useCallback(() => {
    stopComposerPlayback();
    navigation.goBack();
  }, [navigation, stopComposerPlayback]);

  // The cross goes back to the camera, or leaves when another screen handed the picture in (a Chithi, say).
  const handleDiscard = useCallback(() => {
    if (initialImageUri) {
      handleClose();
      return;
    }
    handleRemove();
    setBackgroundMode(false);
    setDrawing(null);
    setTextFont('classic');
    overlays.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialImageUri, handleClose, handleRemove, overlays.clear]);

  const handleOverlayTap = useCallback((item: Overlay) => {
    if (item.kind === 'text') setTextEditing({ item });
  }, []);

  const handleTextDone = useCallback(
    (content: OverlayContent | null) => {
      const id = textEditing?.item?.id;
      if (id && content) overlays.update(id, content);
      else if (id) overlays.remove(id);
      else if (content) overlays.add(content);
      setTextEditing(null);
    },
    [textEditing, overlays],
  );

  const handleMode = useCallback(
    (mode: StoryMode) => {
      if (mode === 'text') {
        setBackgroundMode(true);
        setCurrentBackgroundColor(c => c ?? { bgColor: '#0084FF', textColor: 'white' });
      } else if (mode === 'collage') void handleGallery('photo');
      else if (mode === 'music') openMusicSheet();
    },
    [handleGallery, openMusicSheet],
  );

  const inCamera = !media && !collage && !backgroundMode;
  // Back at the camera, the next story starts without the last one's card.
  useEffect(() => {
    if (inCamera) setInteractive(null);
  }, [inCamera]);
  // Overlays are drawn into the picture, so they are offered where there is a picture to draw into.
  const canDecorate = !!collage || media?.type === 'image' || backgroundMode;
  const overlayLayer = (
    <StoryOverlayLayer
      overlays={overlays}
      binLine={screenHeight - insets.bottom - 160}
      drawing={drawing}
      onTap={handleOverlayTap}
    />
  );
  const textColor = currentBackgroundColor?.textColor ?? 'white';
  const musicChip = selectedMusic ? (
    <MusicChip title={selectedMusic.title} onPress={openMusicSheet} onRemove={() => setSelectedMusic(null)} />
  ) : null;

  return (
    <BottomSheetModalProvider>
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom + 8 }]}>
      <ScreenBars icons="light" />
      {composerAudio ? (
        <Video
          ref={composerAudioRef}
          source={{ uri: composerAudio }}
          style={styles.hiddenAudio}
          paused={!shouldPlayComposerMusic}
          repeat
          ignoreSilentSwitch="ignore"
          playInBackground={false}
          playWhenInactive={false}
          // Beside a video the track must not take the audio focus, or Android pauses the video.
          disableFocus={media?.type === 'video'}
          onError={() => undefined}
        />
      ) : null}

      {/* Its own view for text: turned off while the keyboard is still closing, it kept the room it had
          made for the keyboard and left the camera at half height. */}
      <KeyboardAvoidingView
        key={backgroundMode ? 'text' : 'canvas'}
        behavior="padding"
        enabled={backgroundMode}
        style={styles.fill}
      >
        <View style={styles.stage} onLayout={e => setStageHeight(e.nativeEvent.layout.height)}>
          {inCamera ? (
            <StoryCamera
              active={isScreenFocused}
              onClose={handleClose}
              onCapture={handleCapture}
              onOpenLibrary={() => void handleGallery()}
              onMode={handleMode}
            >
              {musicChip}
            </StoryCamera>
          ) : collage || media ? (
            <View
              style={styles.fill}
              onLayout={e => setPreviewArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
            >
              {collage ? (
                previewArea ? (
                  <StoryCollageEditor
                    ref={collageRef}
                    photos={collage}
                    areaWidth={previewArea.w}
                    areaHeight={previewArea.h}
                    showLayouts={layoutsOpen}
                  >
                    {overlayLayer}
                  </StoryCollageEditor>
                ) : null
              ) : media?.type === 'image' && previewUri ? (
                previewArea ? (
                  <StorySinglePhotoEditor
                    ref={singlePhotoRef}
                    uri={previewUri}
                    areaWidth={previewArea.w}
                    areaHeight={previewArea.h}
                  >
                    {overlayLayer}
                  </StorySinglePhotoEditor>
                ) : null
              ) : media?.type === 'video' && previewUri ? (
                <>
                  {/* Portrait video fills the width edge to edge (no side bars); a landscape one stays whole. */}
                  <Video
                    source={{ uri: previewUri }}
                    style={styles.fill}
                    resizeMode={videoIsPortrait ? 'cover' : 'contain'}
                    onLoad={(e: any) => {
                      const ns = e?.naturalSize;
                      if (ns?.width && ns?.height) {
                        const portrait = ns.orientation === 'portrait' || ns.height > ns.width;
                        setVideoIsPortrait(portrait);
                      }
                    }}
                    paused={isVideoPreviewPaused}
                    repeat
                    muted={!!composerAudio}
                    ignoreSilentSwitch="ignore"
                    onEnd={() => composerAudioRef.current?.seek(0)}
                  />
                  <Pressable
                    style={styles.videoControl}
                    onPress={() => setIsVideoPreviewPaused(prev => !prev)}
                    accessibilityRole="button"
                  >
                    <StoryIcon name={isVideoPreviewPaused ? 'play' : 'pause'} size={18} color="white" />
                    <Text style={styles.videoControlText}>{isVideoPreviewPaused ? 'Play' : 'Pause'}</Text>
                  </Pressable>
                </>
              ) : (
                <View style={styles.loading}>
                  <ActivityIndicator size="large" color={STORY_PINK} />
                  <Text style={styles.loadingText}>Preview unavailable</Text>
                </View>
              )}
            </View>
          ) : (
            <View style={[styles.fill, { backgroundColor: currentBackgroundColor?.bgColor ?? '#0084FF' }]}>
              <View
                ref={textCanvasRef}
                collapsable={false}
                style={[styles.textStage, { backgroundColor: currentBackgroundColor?.bgColor ?? '#0084FF' }]}
              >
                <TextInput
                  placeholder={overlays.hasAny ? '' : 'Write something for your story...'}
                  placeholderTextColor={textColor === 'white' ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.45)'}
                  value={caption}
                  onChangeText={setCaption}
                  multiline
                  autoFocus
                  style={[styles.textInput, { color: textColor }, textFontStyle(textFont, caption)]}
                  testID="story-text-input"
                />
                {overlayLayer}
              </View>
              {/* Outside the canvas, so it is never drawn into the story's picture. */}
              <PostLinkHint text={caption} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="always"
                style={styles.fontStripWrap}
                contentContainerStyle={styles.fontStrip}
              >
                {TEXT_FONTS.map(font => {
                  const on = font.key === textFont;
                  return (
                    <Pressable
                      key={font.key}
                      onPress={() => setTextFont(font.key)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      hitSlop={5}
                      style={[styles.fontPill, on && styles.fontPillOn]}
                    >
                      <Text style={[styles.fontPillText, on && styles.fontPillTextOn]}>{font.label}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="always"
                style={styles.colorStripWrap}
                contentContainerStyle={styles.colorStrip}
              >
                {STORY_BACKGROUND_OPTIONS.map((opt, idx) => (
                  <Pressable
                    key={`${opt.bgColor}-${idx}`}
                    onPress={() => setCurrentBackgroundColor(opt)}
                    accessibilityRole="button"
                    accessibilityLabel={`Background ${idx + 1}`}
                    style={[
                      styles.colorDot,
                      { backgroundColor: opt.bgColor },
                      currentBackgroundColor?.bgColor === opt.bgColor && styles.colorDotOn,
                    ]}
                  />
                ))}
              </ScrollView>
            </View>
          )}

          {!inCamera && drawing ? (
            <DrawTools
              color={drawing.color}
              width={drawing.width}
              canUndo={overlays.strokes.length > 0}
              onColor={color => setDrawing(d => d && { ...d, color })}
              onWidth={width => setDrawing(d => d && { ...d, width })}
              onUndo={overlays.undoStroke}
              onDone={() => setDrawing(null)}
            />
          ) : !inCamera ? (
            <>
              <View style={styles.closeSpot}>
                <GlassButton icon="close" label="Discard" onPress={handleDiscard} />
              </View>
              <View style={styles.toolStack}>
                {canDecorate ? (
                  <>
                    <GlassButton icon="Aa" label="Add text" onPress={() => setTextEditing({})} />
                    <GlassButton
                      icon="happy-outline"
                      label="Add stickers"
                      onPress={() => {
                        Keyboard.dismiss();
                        setStickersOpen(true);
                      }}
                    />
                  </>
                ) : null}
                <GlassButton icon="musical-notes" label="Add music" onPress={openMusicSheet} />
                {canDecorate ? (
                  <GlassButton
                    icon="brush"
                    label="Draw"
                    onPress={() => {
                      Keyboard.dismiss();
                      setDrawing({ color: '#FFFFFF', width: 9 });
                    }}
                  />
                ) : null}
                {collage ? (
                  <>
                    <GlassButton
                      icon="grid-outline"
                      label="Layouts"
                      active={layoutsOpen}
                      onPress={() => setLayoutsOpen(open => !open)}
                    />
                    <GlassButton
                      icon="images-outline"
                      label="Choose other photos"
                      onPress={() => void handleGallery('photo')}
                    />
                  </>
                ) : null}
              </View>
              {musicChip ? (
                <View style={styles.musicSpot} pointerEvents="box-none">
                  {musicChip}
                </View>
              ) : null}
              <OverlayBin overlays={overlays} />
              {interactive && stageHeight && !drawing ? (
                <EditableInteractive
                  key={interactive.type}
                  value={interactive}
                  height={stageHeight}
                  onChange={setInteractive}
                  onRemove={() => setInteractive(null)}
                />
              ) : null}
            </>
          ) : null}
        </View>

        {!inCamera ? (
          <DestinationBar
            visibility={isPrivateProfile && visibility === 'PUBLIC' ? 'FRIENDS' : visibility}
            onChange={setVisibility}
            friendsOnly={isPrivateProfile}
            allowCircle={false}
            avatar={typeof userImage === 'string' ? userImage : undefined}
            canSend={canPost}
            sending={uploading}
            onSend={handleShare}
          />
        ) : null}
      </KeyboardAvoidingView>

      <StickerSheet
        visible={stickersOpen}
        onClose={() => setStickersOpen(false)}
        onPick={overlays.add}
        interactive={interactiveAllowed ? (isPageMode ? ['POLL', 'QUESTION'] : ['POLL', 'QUESTION', 'CHITHI']) : []}
        onInteractive={type => setInteractive(newInteractive(type))}
        onMusic={openMusicSheet}
      />
      {textEditing ? (
        <TextEditor initial={textEditing.item?.kind === 'text' ? textEditing.item : undefined} onDone={handleTextDone} />
      ) : null}

      <MusicPickerSheet
        visible={musicOpen}
        onClose={() => setMusicOpen(false)}
        selectedId={selectedMusic?.id ?? null}
        selectedAudioUrl={selectedMusic?.audio ?? null}
        onSelect={track => {
          setSelectedMusic({
            id: track.id,
            audio: track.audioUrl,
            title: track.title,
            cover: track.cover ?? DEFAULT_MUSIC_IMAGE,
            timeFrame: track.timeFrame ?? '',
            duration: track.duration,
          });
          setMusicOpen(false);
        }}
      />
    </View>
    </BottomSheetModalProvider>
  );
};

export default CreateStoryScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  hiddenAudio: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  stage: { flex: 1, borderRadius: 26, overflow: 'hidden', backgroundColor: '#0B0B0F' },
  fill: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#FFFFFF', fontSize: 13 },
  videoControl: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.58)',
    borderRadius: 22,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  videoControlText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  textStage: { flex: 1, justifyContent: 'center', overflow: 'hidden' },
  textInput: {
    maxHeight: '60%',
    paddingHorizontal: 30,
    fontSize: 30,
    lineHeight: 40,
    fontWeight: '700',
    textAlign: 'center',
  },
  fontStripWrap: { position: 'absolute', left: 0, right: 0, bottom: 62 },
  fontStrip: { flexGrow: 1, justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  fontPill: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.22)' },
  fontPillOn: { backgroundColor: '#FFFFFF' },
  fontPillText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' },
  fontPillTextOn: { color: '#0E0F14' },
  colorStripWrap: { position: 'absolute', left: 0, right: 0, bottom: 14 },
  colorStrip: { paddingHorizontal: 16, paddingVertical: 4, gap: 10, alignItems: 'center' },
  colorDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  colorDotOn: { borderWidth: 3, borderColor: '#FFFFFF' },
  closeSpot: { position: 'absolute', top: 12, left: 14 },
  toolStack: { position: 'absolute', top: 12, right: 12, gap: 12 },
  musicSpot: { position: 'absolute', top: 14, left: 62, right: 62, alignItems: 'center' },
});

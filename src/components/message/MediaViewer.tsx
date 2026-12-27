import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, FlatList, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import LinearGradient from 'react-native-linear-gradient';
import Video, { type VideoRef } from 'react-native-video';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, Easing, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDecay, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Download, Forward, Pause, Play, Reply, RotateCw, Trash2, X } from 'lucide-react-native';

import { useLanguage } from '../../context/LanguageContext';
import { useMediaDownload } from '../../hooks/useMediaDownload';
import type { ViewerItem } from '../../services/chatMediaItems';
import { useMediaSource } from '../../services/e2ee/encryptedMedia';
import { useAutoDownload } from '../../services/v2/interactive';
import { ScreenBars } from '../../ui/ScreenBars';
import { clockText, fitInside, keepInside, pulledAway, settlePage } from '../../utils/mediaPager';

/** Black between two pages while swiping. */
const GAP = 20;
const MAX_ZOOM = 5;
const THUMB = 40;
const THUMB_STEP = THUMB + 6;
const SETTLE = { duration: 260, easing: Easing.out(Easing.cubic) };
const PINK = '#FF4E8C';
/** FastImage's own style type refuses a plain View style. */
const FULL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as object;

const TEXT = {
  en: { close: 'Close', save: 'Save to gallery', saved: 'Saved', reply: 'Reply', forward: 'Forward', del: 'Delete', play: 'Play', pause: 'Pause', of: '{n} of {total}', photo: 'Photo', video: 'Video', failed: "Couldn't open. Tap to try again.", position: 'Position in video' },
  bn: { close: 'বন্ধ করুন', save: 'গ্যালারিতে সেভ করুন', saved: 'সেভ হয়েছে', reply: 'রিপ্লাই', forward: 'ফরওয়ার্ড', del: 'মুছুন', play: 'চালান', pause: 'থামান', of: '{total}টির মধ্যে {n}', photo: 'ছবি', video: 'ভিডিও', failed: 'খোলা যায়নি। আবার চেষ্টা করতে চাপুন।', position: 'ভিডিওর অবস্থান' },
};
type Copy = typeof TEXT.en;

type Actions = {
  onReply?: (id: string) => void;
  onForward?: (id: string) => void;
  onDelete?: (id: string) => void;
};
type Props = Actions & {
  items: ViewerItem[];
  /** The one to open; null keeps the viewer closed. */
  startId: string | null;
  onClose: () => void;
};

/**
 * Photos and videos full screen, on black. Swipe sideways to the next one; swiping past the first or last closes it,
 * and so does pulling up or down. Pinch or double tap to zoom, tap to hide the buttons.
 */
export default function MediaViewer({ items, startId, onClose, ...actions }: Props) {
  const back = useRef<(() => void) | null>(null);
  if (!startId || !items.length) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent accessibilityViewIsModal onRequestClose={() => (back.current ?? onClose)()}>
      {/* A modal is its own window on Android, so gestures need their own root. */}
      <GestureHandlerRootView style={s.fill}>
        <Viewer key={startId} items={items} startId={startId} onClose={onClose} back={back} {...actions} />
      </GestureHandlerRootView>
    </Modal>
  );
}

function Viewer({ items, startId, onClose, back, onReply, onForward, onDelete }: Actions & { items: ViewerItem[]; startId: string; onClose: () => void; back: React.RefObject<(() => void) | null> }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { lang } = useLanguage();
  const t = TEXT[lang];
  const preload = useAutoDownload('photo');
  const preloadVideo = useAutoDownload('video');
  const step = width + GAP;
  const count = items.length;

  // Followed by id, not by place: messages can arrive or be deleted while this is open.
  const [id, setId] = useState(startId);
  const lastIndex = useRef(0);
  const found = items.findIndex(i => i.id === id);
  const index = found >= 0 ? found : Math.min(lastIndex.current, count - 1);
  const item = items[index]!;
  useEffect(() => {
    lastIndex.current = index;
    if (item.id !== id) setId(item.id);
  }, [index, item.id, id]);

  /* ── motion ── */
  const target = useSharedValue(-index * step);
  const offset = useSharedValue(-index * step);
  const drop = useSharedValue(0); // pulled up or down
  const shown = useSharedValue(0); // 0 closed, 1 open
  const scale = useSharedValue(1);
  const zx = useSharedValue(0);
  const zy = useSharedValue(0);
  const fitW = useSharedValue(width);
  const fitH = useSharedValue(height);
  const from = useSharedValue({ offset: 0, zx: 0, zy: 0, scale: 1, fx: 0, fy: 0 });
  const mode = useSharedValue<0 | 1 | 2 | 3>(0); // 1 sideways, 2 up or down, 3 moving a zoomed picture

  useEffect(() => { shown.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }); }, [shown]);

  // A swipe has already set the target; this is for everything else that changes the place (thumbnails, a new list).
  useLayoutEffect(() => {
    const wanted = -index * step;
    if (Math.abs(target.value - wanted) < 1) return;
    cancelAnimation(offset);
    target.value = wanted;
    offset.value = wanted;
  }, [index, step, target, offset]);

  const sizes = useRef(new Map<string, { w: number; h: number }>());
  const applySize = useCallback((key: string) => {
    const size = sizes.current.get(key);
    const fitted = fitInside(size?.w ?? 0, size?.h ?? 0, width, height);
    fitW.value = fitted.w;
    fitH.value = fitted.h;
  }, [width, height, fitW, fitH]);
  useEffect(() => {
    scale.value = 1; zx.value = 0; zy.value = 0;
    applySize(item.id);
  }, [item.id, applySize, scale, zx, zy]);
  const currentId = useRef(item.id);
  currentId.current = item.id;
  const onSize = useCallback((key: string, w: number, h: number) => {
    sizes.current.set(key, { w, h });
    if (key === currentId.current) applySize(key);
  }, [applySize]);

  const closing = useRef(false);
  const leave = useCallback((after?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    setPaused(true);
    const done = () => {
      onClose();
      // The next dialog or sheet can only open once this window is gone.
      if (after) setTimeout(after, 250);
    };
    shown.value = withTiming(0, { duration: 180 }, () => { runOnJS(done)(); });
  }, [onClose, shown]);
  back.current = () => leave();

  const show = useCallback((i: number) => { const next = itemsRef.current[i]; if (next) setId(next.id); }, []);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  /* ── buttons on and off ── */
  const [chrome, setChrome] = useState(true);
  const chromeOn = useSharedValue(1);
  useEffect(() => { chromeOn.value = withTiming(chrome ? 1 : 0, { duration: 180 }); }, [chrome, chromeOn]);
  const reader = useRef(false);
  useEffect(() => { AccessibilityInfo.isScreenReaderEnabled().then(on => { reader.current = on; }).catch(() => undefined); }, []);
  const toggleChrome = useCallback(() => setChrome(v => reader.current || !v), []);

  /* ── video ── */
  const isVideo = item.type === 'video';
  const video = useRef<VideoRef>(null);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const time = useSharedValue(0);
  // Kept with its id: a page reports its length before this component's own effects run.
  const [loaded, setLoaded] = useState<{ id: string; seconds: number } | null>(null);
  const length = loaded?.id === item.id ? loaded.seconds : 0;
  const onLength = useCallback((key: string, seconds: number) => setLoaded({ id: key, seconds }), []);
  /** The buttons left by themselves (a video playing), so they come back with the next one. Hidden by a tap, they stay hidden. */
  const autoHid = useRef(false);
  useEffect(() => {
    setPaused(false); setEnded(false); time.value = 0;
    if (isVideo || autoHid.current) setChrome(true);
    autoHid.current = false;
  }, [item.id, isVideo, time]);
  // Playing: the buttons step aside, so nothing covers the picture.
  useEffect(() => {
    if (!isVideo || paused || !length || !chrome) return undefined;
    const timer = setTimeout(() => { if (!reader.current) { autoHid.current = true; setChrome(false); } }, 3000);
    return () => clearTimeout(timer);
  }, [isVideo, paused, length, chrome]);
  const playPause = () => {
    if (ended) { video.current?.seek(0); setEnded(false); setPaused(false); return; }
    setPaused(p => !p);
  };
  const seek = useCallback((to: number) => { video.current?.seek(to); setEnded(false); }, []);
  const onEnd = useCallback(() => { setEnded(true); setPaused(true); setChrome(true); }, []);

  /* ── touches ── */
  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .maxPointers(1)
      .minDistance(8)
      .onStart(e => {
        cancelAnimation(offset); cancelAnimation(zx); cancelAnimation(zy);
        mode.value = scale.value > 1.01 ? 3 : Math.abs(e.translationX) >= Math.abs(e.translationY) ? 1 : 2;
        from.value = { ...from.value, offset: offset.value, zx: zx.value, zy: zy.value };
      })
      .onUpdate(e => {
        if (mode.value === 1) offset.value = from.value.offset + e.translationX;
        else if (mode.value === 2) drop.value = e.translationY;
        else if (mode.value === 3) {
          zx.value = keepInside(from.value.zx + e.translationX, fitW.value, scale.value, width);
          zy.value = keepInside(from.value.zy + e.translationY, fitH.value, scale.value, height);
        }
      })
      .onEnd(e => {
        if (mode.value === 1) {
          const at = Math.round(-target.value / step);
          // The finger's own way decides: swiping quickly, the last page is still sliding in when the next swipe ends.
          const to = settlePage(at, count, e.translationX, e.velocityX, width);
          mode.value = 0;
          if (to === 'close') {
            offset.value = withTiming(target.value + Math.sign(e.translationX) * step, { duration: 200 });
            runOnJS(leave)();
            return;
          }
          target.value = -to * step;
          offset.value = withTiming(target.value, SETTLE);
          if (to !== at) runOnJS(show)(to);
        } else if (mode.value === 2) {
          mode.value = 0;
          if (pulledAway(drop.value, e.velocityY)) {
            drop.value = withTiming(Math.sign(drop.value) * height, { duration: 240, easing: Easing.out(Easing.quad) });
            runOnJS(leave)();
          } else drop.value = withSpring(0, { damping: 24, stiffness: 260 });
        } else if (mode.value === 3) {
          mode.value = 0;
          const roomX = Math.max(0, (fitW.value * scale.value - width) / 2);
          const roomY = Math.max(0, (fitH.value * scale.value - height) / 2);
          zx.value = withDecay({ velocity: e.velocityX, clamp: [-roomX, roomX] });
          zy.value = withDecay({ velocity: e.velocityY, clamp: [-roomY, roomY] });
        }
      })
      // Interrupted by the phone or a second finger: everything goes back to its place.
      .onFinalize(() => {
        if (mode.value === 1) offset.value = withTiming(target.value, SETTLE);
        if (mode.value === 2) drop.value = withTiming(0, SETTLE);
        mode.value = 0;
      });

    const pinch = Gesture.Pinch()
      .enabled(!isVideo)
      .onStart(e => {
        cancelAnimation(zx); cancelAnimation(zy);
        from.value = { offset: offset.value, zx: zx.value, zy: zy.value, scale: scale.value, fx: e.focalX - width / 2, fy: e.focalY - height / 2 };
      })
      .onUpdate(e => {
        const f = from.value;
        const next = Math.min(MAX_ZOOM * 1.2, Math.max(0.7, f.scale * e.scale));
        const k = next / f.scale;
        scale.value = next;
        // What was between the fingers stays between them.
        zx.value = e.focalX - width / 2 - (f.fx - f.zx) * k;
        zy.value = e.focalY - height / 2 - (f.fy - f.zy) * k;
      })
      .onEnd(() => {
        const to = Math.min(MAX_ZOOM, Math.max(1, scale.value));
        const k = to / scale.value;
        scale.value = withTiming(to, SETTLE);
        zx.value = withTiming(to === 1 ? 0 : keepInside(zx.value * k, fitW.value, to, width), SETTLE);
        zy.value = withTiming(to === 1 ? 0 : keepInside(zy.value * k, fitH.value, to, height), SETTLE);
      });

    const double = Gesture.Tap()
      .enabled(!isVideo)
      .numberOfTaps(2)
      .onEnd((e, ok) => {
        if (!ok) return;
        const to = scale.value > 1.01 ? 1 : 2.5;
        scale.value = withTiming(to, SETTLE);
        zx.value = withTiming(to === 1 ? 0 : keepInside((width / 2 - e.x) * (to - 1), fitW.value, to, width), SETTLE);
        zy.value = withTiming(to === 1 ? 0 : keepInside((height / 2 - e.y) * (to - 1), fitH.value, to, height), SETTLE);
      });
    const single = Gesture.Tap().onEnd((_e, ok) => { if (ok) runOnJS(toggleChrome)(); });

    return Gesture.Race(Gesture.Simultaneous(pan, pinch), Gesture.Exclusive(double, single));
  }, [isVideo, count, step, width, height, leave, show, toggleChrome, offset, target, drop, scale, zx, zy, fitW, fitH, from, mode]);

  /* ── looks that follow the finger ── */
  /** 0 in place, 1 on its way out: pulled up or down, or swiped past the first or last. */
  const away = (dropped: number, at: number) => {
    'worklet';
    const past = Math.max(at, -(count - 1) * step - at, 0);
    return Math.min(1, Math.max(Math.abs(dropped) / (height * 0.5), past / width));
  };
  const backdrop = useAnimatedStyle(() => ({ opacity: shown.value * (1 - away(drop.value, offset.value) * 0.85) }));
  const strip = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));
  const stage = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: drop.value }, { scale: (0.94 + 0.06 * shown.value) * (1 - Math.min(0.25, Math.abs(drop.value) / (height * 1.6))) }],
  }));
  const zoomed = useAnimatedStyle(() => ({ transform: [{ translateX: zx.value }, { translateY: zy.value }, { scale: scale.value }] }));
  const buttons = useAnimatedStyle(() => ({ opacity: chromeOn.value * shown.value * (1 - Math.min(1, away(drop.value, offset.value) * 4)) }));

  const saver = useMediaDownload();
  const place = count > 1 ? t.of.replace('{n}', String(index + 1)).replace('{total}', String(count)) : '';
  const when = item.at ? new Date(item.at).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  const under = [when, place].filter(Boolean).join('  ·  ');
  const hasActions = !!(onReply || onForward || onDelete);

  return (
    <View style={s.fill} onAccessibilityEscape={() => leave()}>
      <ScreenBars icons="light" />
      <Animated.View style={[StyleSheet.absoluteFill, s.black, backdrop]} />

      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[s.fill, stage]}
          accessible
          accessibilityRole={count > 1 ? 'adjustable' : 'image'}
          accessibilityLabel={[isVideo ? t.video : t.photo, item.title, under].filter(Boolean).join(', ')}
          accessibilityActions={count > 1 ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
          onAccessibilityAction={e => show(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        >
          <Animated.View style={[s.fill, strip]}>
            {/* Only the open one and its neighbours exist, however many the chat has. */}
            {items.slice(Math.max(0, index - 1), index + 2).map((it, k) => {
              const i = Math.max(0, index - 1) + k;
              return (
                <View key={it.id} style={[s.page, { left: i * step, width, height }]}>
                  <Animated.View style={[s.fill, i === index ? zoomed : null]}>
                    {it.type === 'image' ? (
                      <PhotoPage item={it} load={i === index || preload} onSize={onSize} t={t} />
                    ) : (
                      <VideoPage item={it} active={i === index} load={preloadVideo} video={video} paused={paused} time={time} onLength={onLength} onEnd={onEnd} t={t} />
                    )}
                  </Animated.View>
                </View>
              );
            })}
          </Animated.View>
        </Animated.View>
      </GestureDetector>

      {isVideo && length > 0 ? (
        <Animated.View style={[StyleSheet.absoluteFill, s.center, buttons]} pointerEvents={chrome ? 'box-none' : 'none'}>
          <Pressable onPress={playPause} accessibilityRole="button" accessibilityLabel={paused ? t.play : t.pause} style={({ pressed }) => [s.play, pressed && s.pressed]}>
            {paused ? <Play size={30} color="#FFFFFF" fill="#FFFFFF" style={s.playNudge} /> : <Pause size={30} color="#FFFFFF" fill="#FFFFFF" />}
          </Pressable>
        </Animated.View>
      ) : null}

      <Animated.View style={[s.top, buttons]} pointerEvents={chrome ? 'box-none' : 'none'}>
        <LinearGradient colors={['rgba(0,0,0,0.82)', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0)']} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={[s.topRow, { paddingTop: insets.top + 6 }]}>
          <Disc label={t.close} onPress={() => leave()}><X size={21} color="#FFFFFF" /></Disc>
          <View style={s.titles}>
            {item.title ? <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={s.title}>{item.title}</Text> : null}
            {under ? <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={s.under}>{under}</Text> : null}
          </View>
          <Disc label={saver.downloadState === 'done' ? t.saved : t.save} disabled={saver.downloadState === 'downloading'} onPress={() => void saver.download(item.url, item.type)}>
            {saver.downloadState === 'downloading' ? <ActivityIndicator size="small" color="#FFFFFF" /> : saver.downloadState === 'done' ? <Check size={21} color="#FFFFFF" /> : <Download size={20} color="#FFFFFF" />}
          </Disc>
        </View>
      </Animated.View>

      <Animated.View style={[s.bottom, { paddingBottom: Math.max(insets.bottom, 14) }, buttons]} pointerEvents={chrome ? 'box-none' : 'none'}>
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)']} style={StyleSheet.absoluteFill} pointerEvents="none" />
        {isVideo && length > 0 ? <Scrubber time={time} length={length} onSeek={seek} label={t.position} /> : null}
        {count > 1 ? <Thumbs items={items} index={index} width={width} load={preload} onPick={show} t={t} /> : null}
        {hasActions ? (
          <View style={s.actions}>
            {onReply ? <Action label={t.reply} icon={<Reply size={21} color="#FFFFFF" />} onPress={() => leave(() => onReply(item.id))} /> : null}
            {onForward ? <Action label={t.forward} icon={<Forward size={21} color="#FFFFFF" />} onPress={() => leave(() => onForward(item.id))} /> : null}
            {onDelete ? <Action label={t.del} icon={<Trash2 size={21} color="#FFFFFF" />} onPress={() => leave(() => onDelete(item.id))} /> : null}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

function Failed({ t, onRetry }: { t: Copy; onRetry: () => void }) {
  return (
    <View style={[StyleSheet.absoluteFill, s.center]}>
      <Pressable onPress={onRetry} accessibilityRole="button" style={s.failed}>
        <RotateCw size={24} color="#FFFFFF" />
        <Text style={s.failedText}>{t.failed}</Text>
      </Pressable>
    </View>
  );
}
const Spinner = () => <View style={[StyleSheet.absoluteFill, s.center]} pointerEvents="none"><ActivityIndicator size="large" color="#FFFFFF" /></View>;

const PhotoPage = React.memo(function PhotoPage({ item, load, onSize, t }: { item: ViewerItem; load: boolean; onSize: (id: string, w: number, h: number) => void; t: Copy }) {
  const source = useMediaSource(item.url, load);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  if (source.status === 'failed' || state === 'failed') {
    return <Failed t={t} onRetry={() => { setState('loading'); setAttempt(a => a + 1); if (source.status === 'failed') source.retry(); }} />;
  }
  return (
    <>
      {load && source.status === 'ready' ? (
        <FastImage
          key={attempt}
          source={{ uri: source.uri }}
          style={FULL}
          resizeMode={FastImage.resizeMode.contain}
          onLoad={e => { setState('ready'); onSize(item.id, e.nativeEvent.width, e.nativeEvent.height); }}
          onError={() => setState('failed')}
        />
      ) : null}
      {state === 'loading' ? <Spinner /> : null}
    </>
  );
});

const VideoPage = React.memo(function VideoPage({ item, active, load, video, paused, time, onLength, onEnd, t }: {
  item: ViewerItem; active: boolean; load: boolean; video: React.RefObject<VideoRef | null>; paused: boolean; time: SharedValue<number>; onLength: (id: string, seconds: number) => void; onEnd: () => void; t: Copy;
}) {
  // Beside the open one it waits, paused on its first picture, so it slides in and out whole.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  const wanted = visited || load;
  const source = useMediaSource(item.url, wanted);
  const player = useRef<VideoRef>(null);
  const [length, setLength] = useState(0);
  useEffect(() => {
    if (!active) return;
    video.current = player.current;
    if (!length) return;
    player.current?.seek(0);
    onLength(item.id, length);
  }, [active, length, video, onLength, item.id]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  if (source.status === 'failed' || state === 'failed') {
    return <Failed t={t} onRetry={() => { setState('loading'); setAttempt(a => a + 1); if (source.status === 'failed') source.retry(); }} />;
  }
  return (
    <>
      {state === 'loading' && item.thumbnail ? <FastImage source={{ uri: item.thumbnail }} style={FULL} resizeMode={FastImage.resizeMode.contain} /> : null}
      {wanted && source.status === 'ready' ? (
        <Video
          key={attempt}
          ref={player}
          source={{ uri: source.uri }}
          style={s.fill}
          resizeMode="contain"
          paused={paused || !active}
          ignoreSilentSwitch="ignore"
          progressUpdateInterval={250}
          onLoad={e => { setState('ready'); setLength(e.duration); }}
          onProgress={e => { if (active) time.value = e.currentTime; }}
          onEnd={() => { if (active) onEnd(); }}
          onError={() => setState('failed')}
        />
      ) : null}
      {state === 'loading' ? <Spinner /> : null}
    </>
  );
});

/** Drag anywhere on the line to move through the video. */
function Scrubber({ time, length, onSeek, label }: { time: SharedValue<number>; length: number; onSeek: (to: number) => void; label: string }) {
  const [seconds, setSeconds] = useState(0);
  const wide = useSharedValue(1);
  const held = useSharedValue(-1); // seconds under the finger, -1 when not held
  const grown = useSharedValue(0);
  useAnimatedReaction(() => Math.floor(held.value >= 0 ? held.value : time.value), (now, before) => { if (now !== before) runOnJS(setSeconds)(now); });
  const pan = useMemo(() => {
    const at = (x: number) => { 'worklet'; return Math.min(1, Math.max(0, x / wide.value)) * length; };
    return Gesture.Pan()
      .minDistance(0)
      .hitSlop({ top: 14, bottom: 14 })
      .onBegin(e => { held.value = at(e.x); grown.value = withTiming(1, { duration: 120 }); })
      .onUpdate(e => { held.value = at(e.x); })
      .onFinalize(() => {
        // Shown at its new place at once; the player's own report follows.
        time.value = held.value;
        runOnJS(onSeek)(held.value);
        held.value = -1;
        grown.value = withTiming(0, { duration: 160 });
      });
  }, [length, onSeek, held, grown, time, wide]);
  const played = useAnimatedStyle(() => ({ width: `${Math.min(1, (held.value >= 0 ? held.value : time.value) / length) * 100}%` }));
  const track = useAnimatedStyle(() => ({ height: 4 + grown.value * 4 }));
  const jump = (by: number) => { const to = Math.min(length, Math.max(0, time.value + by)); time.value = to; onSeek(to); };
  return (
    <View style={s.scrub}>
      <Text maxFontSizeMultiplier={1.2} style={s.time}>{clockText(seconds)}</Text>
      <GestureDetector gesture={pan}>
        <View
          style={s.trackArea}
          onLayout={e => { wide.value = Math.max(1, e.nativeEvent.layout.width); }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: `${clockText(seconds)} / ${clockText(length)}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={e => jump(e.nativeEvent.actionName === 'increment' ? 5 : -5)}
        >
          <Animated.View style={[s.track, track]}>
            <Animated.View style={[s.played, played]} />
          </Animated.View>
        </View>
      </GestureDetector>
      <Text maxFontSizeMultiplier={1.2} style={[s.time, s.timeEnd]}>{clockText(length)}</Text>
    </View>
  );
}

/** A tiny picture. A file on this phone is read at that size; a full-size copy of each would fill the memory. */
function SmallPhoto({ link }: { link: string }) {
  const source = useMediaSource(link);
  if (source.status !== 'ready') return null;
  return source.uri.startsWith('file:')
    ? <Image source={{ uri: source.uri }} style={s.small} resizeMode="cover" resizeMethod="resize" />
    : <FastImage source={{ uri: source.uri }} style={FULL} resizeMode={FastImage.resizeMode.cover} />;
}

/** Small pictures of everything in the chat; the open one is always in the middle. */
const Thumbs = React.memo(function Thumbs({ items, index, width, load, onPick, t }: { items: ViewerItem[]; index: number; width: number; load: boolean; onPick: (i: number) => void; t: Copy }) {
  const list = useRef<FlatList<ViewerItem>>(null);
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current) list.current?.scrollToOffset({ offset: index * THUMB_STEP, animated: true });
  }, [index]);
  // The list opens with the picture at the left edge; put it in the middle as soon as there is something to scroll.
  const place = () => {
    if (placed.current) return;
    placed.current = true;
    requestAnimationFrame(() => list.current?.scrollToOffset({ offset: index * THUMB_STEP, animated: false }));
  };
  return (
    <FlatList
      ref={list}
      horizontal
      data={items}
      extraData={index}
      keyExtractor={i => i.id}
      showsHorizontalScrollIndicator={false}
      style={s.thumbs}
      contentContainerStyle={{ paddingHorizontal: (width - THUMB_STEP) / 2 }}
      initialScrollIndex={index}
      onContentSizeChange={place}
      // About one screen of pictures on each side, no more.
      windowSize={3}
      initialNumToRender={12}
      maxToRenderPerBatch={6}
      removeClippedSubviews
      getItemLayout={(_d, i) => ({ length: THUMB_STEP, offset: (width - THUMB_STEP) / 2 + i * THUMB_STEP, index: i })}
      renderItem={({ item, index: i }) => {
        const picture = item.type === 'image' ? item.url : item.thumbnail;
        return (
          <Pressable
            onPress={() => onPick(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: i === index }}
            accessibilityLabel={`${item.type === 'video' ? t.video : t.photo}, ${t.of.replace('{n}', String(i + 1)).replace('{total}', String(items.length))}`}
            style={s.thumbArea}
          >
            <View style={[s.thumb, i === index ? s.thumbOn : s.thumbOff]}>
              {/* Data saver on: only what was opened gets a picture, nothing is fetched for the strip. */}
              {picture && (load || i === index) ? <SmallPhoto link={picture} /> : null}
              {item.type === 'video' ? <View style={[StyleSheet.absoluteFill, s.center]}><Play size={13} color="#FFFFFF" fill="#FFFFFF" /></View> : null}
            </View>
          </Pressable>
        );
      }}
    />
  );
});

function Disc({ label, onPress, disabled, children }: { label: string; onPress: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.disc, pressed && s.pressed]}>
      {children}
    </Pressable>
  );
}

function Action({ label, icon, onPress }: { label: string; icon: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.action, pressed && s.pressed]}>
      {icon}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.actionText}>{label}</Text>
    </Pressable>
  );
}

/** Keeps white words readable on a white picture. */
const SHADOW = { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } };

const s = StyleSheet.create({
  fill: { flex: 1 },
  small: { width: '100%', height: '100%' },
  black: { backgroundColor: '#000000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  page: { position: 'absolute', top: 0 },
  pressed: { opacity: 0.6 },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 40 },
  titles: { flex: 1, alignItems: 'center' },
  title: { ...SHADOW, color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '700' },
  under: { ...SHADOW, color: 'rgba(255,255,255,0.9)', fontSize: 12.5, lineHeight: 17, fontVariant: ['tabular-nums'] },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(40,40,46,0.72)' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 34, gap: 10 },
  actions: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 24 },
  action: { minWidth: 76, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4 },
  actionText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
  play: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,20,24,0.62)' },
  playNudge: { marginLeft: 4 },
  scrub: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 },
  time: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600', minWidth: 36, fontVariant: ['tabular-nums'] },
  timeEnd: { textAlign: 'right' },
  trackArea: { flex: 1, height: 28, justifyContent: 'center' },
  track: { borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.32)' },
  played: { height: '100%', borderRadius: 4, backgroundColor: PINK },
  thumbs: { flexGrow: 0 },
  thumbArea: { width: THUMB_STEP, height: 56, alignItems: 'center', justifyContent: 'center' },
  thumb: { overflow: 'hidden', backgroundColor: '#2A2A31' },
  thumbOn: { width: THUMB, height: 54, borderRadius: 10, borderWidth: 2, borderColor: '#FFFFFF' },
  thumbOff: { width: THUMB - 4, height: 44, borderRadius: 8, opacity: 0.6 },
  failed: { alignItems: 'center', gap: 10, padding: 24 },
  failedText: { color: '#FFFFFF', fontSize: 15, textAlign: 'center' },
});

/**
 * Top of the Book tab, after Hopenity's contest slides: the person in focus sits in the middle with a
 * neighbour peeking in on both sides, dots show the place, and the top of the screen takes its colour
 * from their cover (CoverGlow). Each card is their own cover with their photo and one button to book.
 */
import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn, FadeOut, interpolate, runOnJS, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle,
  useReducedMotion, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import FastImage from '@d11/react-native-fast-image';
import LinearGradient from 'react-native-linear-gradient';
import { darkColors, useAppTheme, useColors } from '../../../context/ThemeContext';
import { Avatar } from '../../../ui';
import VerifiedBadge from '../../VerifiedBadge';
import SwipeRail from '../../tabs/SwipeRail';
import { askCover, savedCover } from './directoryCache';
import { ServiceIcon, serviceColors, type Service } from './serviceColors';

const GAP = 12;
const FACE = 60;
const FOOT = 'rgba(16,14,20,0.96)';

/** The saved cover at once, then the current one. Undefined while we don't know yet, null when they have none. */
function useCover(userId: string): string | null | undefined {
  const [found, setFound] = useState<{ id: string; cover: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    askCover(userId).then(cover => { if (live) setFound({ id: userId, cover }); });
    return () => { live = false; };
  }, [userId]);
  return found?.id === userId ? found.cover : savedCover(userId);
}

export const SLIDE_GAP = GAP;
export const slideWidth = (screen: number) => Math.min(Math.round(screen * 0.8), 400);

export type Slide = {
  id: string;
  name: string;
  uri: string | null;
  verified: boolean;
  line: string;
  price: string;
  fromWord: string | null;
  service: Service;
  /** "24/7", already worded; null hides it. */
  anytime: string | null;
  /** Word on the button. */
  action: string;
  actionLabel: string;
  label: string;
};

type Handlers = { onOpen: (id: string) => void; onBook: (id: string, service: Service) => void };

const CoverSlide = memo(function CoverSlide({ slide: p, width, index, x, onOpen, onBook }: { slide: Slide; width: number; index: number; x: SharedValue<number> } & Handlers) {
  const { isDark } = useAppTheme();
  const still = useReducedMotion();
  const cover = useCover(p.id);
  const [failed, setFailed] = useState<string | null>(null);
  const uri = cover && cover !== failed ? cover : null;
  const coverH = Math.round(width * 0.58);
  // The card in the middle is full size; its neighbours step back.
  const focus = useAnimatedStyle(() => {
    const away = Math.min(1, Math.abs(x.value / (width + GAP) - index));
    return { transform: [{ scale: still ? 1 : interpolate(away, [0, 1], [1, 0.93]) }] };
  });
  return (
    <Animated.View style={[{ width }, focus]}>
      <Pressable
        onPress={() => onOpen(p.id)}
        accessibilityRole="button"
        accessibilityLabel={p.label}
        style={({ pressed }) => [s.card, pressed && s.pressed]}
      >
        {/* Below the cover the card is the same picture, blurred, under a dark shade: white text always reads. */}
        {uri ? (
          <FastImage source={{ uri }} blurRadius={30} resizeMode="cover" style={s.fill as any} accessible={false} />
        ) : cover === undefined ? null : (
          <LinearGradient colors={['#7C5CFF', '#FF4E8C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.fill} />
        )}
        <View style={{ height: coverH }}>
          {uri ? <FastImage source={{ uri }} style={s.fill as any} resizeMode="cover" transition="fade" onError={() => setFailed(uri)} /> : null}
          {/* The cover melts into a near-black foot; the same colour starts the part below, so no line shows. */}
          <LinearGradient colors={['rgba(16,14,20,0)', FOOT]} style={s.coverShade} />
          {p.anytime ? (
            <View style={s.pill}>
              <View style={s.live} />
              <Text style={s.pillText}>{p.anytime}</Text>
            </View>
          ) : null}
        </View>
        <LinearGradient colors={[FOOT, 'rgba(16,14,20,0.6)']} style={[s.fill, { top: coverH }]} />
        <View style={s.info}>
          <View style={s.face}>
            <Avatar uri={p.uri} name={p.name} size={FACE} />
          </View>
          <View style={s.nameRow}>
            <Text style={s.name} numberOfLines={1}>{p.name}</Text>
            {p.verified ? <VerifiedBadge size={17} /> : null}
          </View>
          <Text style={s.line} numberOfLines={1}>{p.line}</Text>
          <Text style={s.price} numberOfLines={1}>
            {p.fromWord ? <Text style={s.from}>{p.fromWord} </Text> : null}
            {p.price}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => onBook(p.id, p.service)}
        accessibilityRole="button"
        accessibilityLabel={p.actionLabel}
        style={({ pressed }) => [s.book, { backgroundColor: serviceColors(p.service, isDark).solid, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
      >
        <ServiceIcon service={p.service} size={16} />
        <Text style={s.bookText}>{p.action}</Text>
      </Pressable>
    </Animated.View>
  );
});

/** `width` is the screen's. `onFocus` names the person in the middle. */
export function CoverSlides({ slides, width, side, onFocus, ...handlers }: { slides: Slide[]; width: number; side: number; onFocus: (id: string) => void } & Handlers) {
  const c = useColors();
  const w = slideWidth(width);
  const step = w + GAP;
  // Opens on the second card, so there is a neighbour on both sides from the start.
  const start = slides.length > 1 ? 1 : 0;
  const ref = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(start * step);
  const [index, setIndex] = useState(start);
  const onScroll = useAnimatedScrollHandler(e => { x.value = e.contentOffset.x; });
  const last = slides.length - 1;
  // The same object every time: a new one would pull the row back while it is being swiped.
  const opening = useMemo(() => ({ x: start * step, y: 0 }), [start, step]);
  useAnimatedReaction(
    () => Math.min(last, Math.max(0, Math.round(x.value / step))),
    (now, before) => { if (before !== null && now !== before) runOnJS(setIndex)(now); },
    [last, step],
  );
  const id = slides[Math.min(index, last)]?.id;
  useEffect(() => { if (id) onFocus(id); }, [id, onFocus]);

  return (
    <View style={{ marginHorizontal: -side }}>
      <SwipeRail>
        <Animated.ScrollView
          ref={ref}
          horizontal
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
          snapToInterval={step}
          // One card per swipe, always resting on a card.
          disableIntervalMomentum
          decelerationRate="fast"
          contentOffset={opening}
          contentContainerStyle={{ paddingHorizontal: (width - w) / 2, gap: GAP }}
        >
          {slides.map((p, i) => <CoverSlide key={p.id} slide={p} width={w} index={i} x={x} {...handlers} />)}
        </Animated.ScrollView>
      </SwipeRail>
      {slides.length > 1 ? (
        <View style={s.dots} accessible={false}>
          {slides.map((p, i) => (
            <View key={p.id} style={[s.dot, { backgroundColor: i === index ? c.textPrimary : c.textSecondary, opacity: i === index ? 1 : 0.35 }, i === index && s.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Colours for the header while it sits on a cover: white text and see-through fields, in light and dark mode. */
export const ON_COVER = {
  ...darkColors,
  textSecondary: 'rgba(255,255,255,0.88)',
  surface: 'rgba(255,255,255,0.14)',
  surface2: 'rgba(255,255,255,0.15)',
};

/** Behind the top of the screen: the focused person's cover, blurred, in its own colours, fading into the page. */
export function CoverGlow({ userId, on, height }: { userId: string; /** False once the slides are scrolled away. */ on: boolean; height: number }) {
  const c = useColors();
  const still = useReducedMotion();
  const cover = useCover(userId);
  const fade = useAnimatedStyle(() => ({ opacity: withTiming(on ? 1 : 0, { duration: still ? 0 : 200 }) }));
  return (
    <Animated.View pointerEvents="none" style={[s.glow, { height }, fade]}>
      {/* Dark while the cover is on its way, the brand colours for someone without one. */}
      {cover === null ? <LinearGradient colors={['#7C5CFF', '#FF4E8C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.fill} /> : <View style={[s.fill, s.waiting]} />}
      {cover ? (
        <Animated.View key={cover} entering={still ? undefined : FadeIn.duration(350)} exiting={still ? undefined : FadeOut.duration(350)} style={s.fill}>
          <FastImage source={{ uri: cover }} blurRadius={50} resizeMode="cover" style={s.fill as any} accessible={false} />
        </Animated.View>
      ) : null}
      {/* Dark enough for white text on a white cover; a warm tint, not black, so such a cover does not turn grey. */}
      <LinearGradient colors={['rgba(38,8,36,0.56)', 'rgba(38,8,36,0.4)']} style={s.fill} />
      <LinearGradient colors={[c.white + '00', c.white]} locations={[0.5, 1]} style={s.fill} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 26, overflow: 'hidden', backgroundColor: '#16161C' },
  pressed: { opacity: 0.94 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  coverShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  pill: { position: 'absolute', left: 14, top: 14, height: 26, borderRadius: 13, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)' },
  live: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' },
  pillText: { fontSize: 12.5, fontWeight: '700', color: '#fff' },
  info: { paddingHorizontal: 16, paddingBottom: 16 },
  face: { width: FACE + 6, height: FACE + 6, borderRadius: FACE / 2 + 3, padding: 3, backgroundColor: '#fff', marginTop: -(FACE / 2 + 3), marginBottom: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3, flexShrink: 1, color: '#fff' },
  // Room on the right for the button beside these two lines.
  line: { fontSize: 14, lineHeight: 20, paddingRight: 130, color: 'rgba(255,255,255,0.82)' },
  price: { fontSize: 16, lineHeight: 22, fontWeight: '700', marginTop: 3, paddingRight: 130, color: '#fff' },
  from: { fontSize: 14, fontWeight: '400', color: 'rgba(255,255,255,0.82)' },
  book: { position: 'absolute', right: 14, bottom: 16, height: 44, borderRadius: 22, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 7 },
  bookText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  waiting: { backgroundColor: '#3A2338' },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 14 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotOn: { width: 22 },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
});

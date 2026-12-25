/**
 * Top of the Book tab, after Hopenity's contest slides: the person in focus sits in the middle with a
 * neighbour peeking in on both sides, dots show the place, and the top of the screen takes its colour
 * from their cover (CoverGlow). Each card is their own cover with their photo and one button to book.
 */
import React, { memo, useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn, FadeOut, interpolate, runOnJS, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle,
  useReducedMotion, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import { createMMKV } from 'react-native-mmkv';
import FastImage from '@d11/react-native-fast-image';
import LinearGradient from 'react-native-linear-gradient';
import { useAppTheme, useColors } from '../../../context/ThemeContext';
import { fetchPublicPerson } from '../../../services/premiumCallService';
import { Avatar } from '../../../ui';
import VerifiedBadge from '../../VerifiedBadge';
import SwipeRail from '../../tabs/SwipeRail';
import { ServiceIcon, serviceColors, type Service } from './serviceColors';

const kv = createMMKV({ id: 'hopechat-booking-covers-v1' });
const asked = new Set<string>();
const GAP = 12;
const FACE = 60;
const FOOT = 'rgba(16,14,20,0.96)';

/** Their cover: the saved one at once, checked again once each time the app runs. */
function useCover(userId: string): string | null {
  const [cover, setCover] = useState<string | null>(() => kv.getString(userId) || null);
  useEffect(() => {
    if (asked.has(userId)) return;
    asked.add(userId);
    let live = true;
    fetchPublicPerson(userId).then(p => {
      if (!p) {
        asked.delete(userId); // could not be read: ask again next time
        return;
      }
      kv.set(userId, p.cover ?? '');
      if (live) setCover(p.cover);
    });
    return () => { live = false; };
  }, [userId]);
  return cover;
}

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
          <Image source={{ uri }} blurRadius={30} resizeMode="cover" style={s.fill as any} accessible={false} />
        ) : (
          <LinearGradient colors={['#7C5CFF', '#FF4E8C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.fill} />
        )}
        <View style={{ height: coverH }}>
          {uri ? <FastImage source={{ uri }} style={s.fill as any} resizeMode="cover" onError={() => setFailed(uri)} /> : null}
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
  const w = Math.min(Math.round(width * 0.8), 400);
  const step = w + GAP;
  // Opens on the second card, so there is a neighbour on both sides from the start.
  const start = slides.length > 1 ? 1 : 0;
  const ref = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(start * step);
  const [index, setIndex] = useState(start);
  const onScroll = useAnimatedScrollHandler(e => { x.value = e.contentOffset.x; });
  const last = slides.length - 1;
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
          decelerationRate="fast"
          contentOffset={{ x: start * step, y: 0 }}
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

/** Behind the top of the screen: the focused person's cover, blurred into a soft colour that fades into the page. */
export function CoverGlow({ userId, scrollY, height }: { userId: string; scrollY: SharedValue<number>; height: number }) {
  const { isDark } = useAppTheme();
  const c = useColors();
  const still = useReducedMotion();
  const [cover, setCover] = useState(() => kv.getString(userId) || null);
  const read = useCallback(() => setCover(kv.getString(userId) || null), [userId]);
  useEffect(() => {
    read();
    const sub = kv.addOnValueChangedListener(k => { if (k === userId) read(); });
    return () => sub.remove();
  }, [read, userId]);
  // Gone once the slides are scrolled away, so the header sits on the plain page over the list.
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 180], [1, 0], 'clamp') }));
  // Light enough for dark text on any cover, dark enough for white text in dark mode.
  const veil = isDark ? ['rgba(11,11,15,0.68)', 'rgba(11,11,15,0.72)', c.white] : ['rgba(255,245,249,0.9)', 'rgba(255,245,249,0.84)', c.white];
  return (
    <Animated.View pointerEvents="none" style={[s.glow, { height }, fade]}>
      {cover ? (
        <Animated.View key={cover} entering={still ? undefined : FadeIn.duration(350)} exiting={still ? undefined : FadeOut.duration(350)} style={s.fill}>
          <Image source={{ uri: cover }} blurRadius={50} resizeMode="cover" style={s.fill as any} accessible={false} />
        </Animated.View>
      ) : null}
      <LinearGradient colors={veil} locations={[0, 0.6, 1]} style={s.fill} />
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
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 14 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotOn: { width: 22 },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
});

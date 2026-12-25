/** The Book tab while it loads for the very first time: the same shapes in the same places, with a light passing over them. */
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import { useAppTheme } from '../../../context/ThemeContext';
import { BookCardSkeleton } from './BookCard';
import { SLIDE_GAP, slideWidth } from './CoverSlides';

function Bar({ w, h, top = 0, color }: { w: number; h: number; top?: number; color: string }) {
  return <View style={{ width: w, height: h, borderRadius: h / 2, marginTop: top, backgroundColor: color }} />;
}

function SlideShape({ width }: { width: number }) {
  const { colors: c } = useAppTheme();
  return (
    <View style={[s.slide, { width, backgroundColor: c.surface }]}>
      <View style={{ height: Math.round(width * 0.58), backgroundColor: c.surface2 }} />
      <View style={s.info}>
        <View style={[s.face, { backgroundColor: c.surface2, borderColor: c.surface }]} />
        <Bar w={width * 0.44} h={16} top={11} color={c.surface2} />
        <Bar w={width * 0.28} h={12} top={11} color={c.surface2} />
        <Bar w={width * 0.22} h={14} top={10} color={c.surface2} />
        <View style={[s.button, { backgroundColor: c.surface2 }]} />
      </View>
    </View>
  );
}

/** Stands in for the category chips, so nothing jumps when they arrive. */
export function ChipsSkeleton() {
  const { colors: c } = useAppTheme();
  return (
    <View style={s.chips} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {[48, 108, 124, 118].map((w, i) => <Bar key={i} w={w} h={34} color={c.surface2} />)}
    </View>
  );
}

export function BookSkeleton({ width, side, gap, cardWidth, label }: { width: number; side: number; gap: number; cardWidth: number; label: string }) {
  const { colors: c, isDark } = useAppTheme();
  const still = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return undefined;
    t.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.ease) }), -1);
    return () => cancelAnimation(t);
  }, [still, t]);
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(t.value, [0, 1], [-width, width]) }] }));
  const w = slideWidth(width);
  const light = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.65)';
  return (
    <View style={s.root} accessible accessibilityLabel={label} accessibilityState={{ busy: true }}>
      <View style={[s.slides, { marginLeft: (width - w) / 2 - w - SLIDE_GAP }]}>
        {[0, 1, 2].map(i => (
          <View key={i} style={i !== 1 && s.aside}><SlideShape width={w} /></View>
        ))}
      </View>
      <View style={s.dots}>
        {[0, 1, 2, 3, 4, 5].map(i => <Bar key={i} w={i === 1 ? 22 : 7} h={7} color={c.surface2} />)}
      </View>
      <View style={{ paddingHorizontal: side }}>
        <Bar w={132} h={18} top={26} color={c.surface2} />
        <View style={[s.grid, { columnGap: gap }]}>
          {[0, 1, 2, 3].map(i => <BookCardSkeleton key={i} width={cardWidth} />)}
        </View>
      </View>
      {still ? null : (
        <Animated.View pointerEvents="none" style={[s.fill, sweep]}>
          <LinearGradient colors={['rgba(255,255,255,0)', light, 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.fill} />
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden', paddingTop: 6 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  slides: { flexDirection: 'row', gap: SLIDE_GAP },
  aside: { transform: [{ scale: 0.93 }] },
  slide: { borderRadius: 26, overflow: 'hidden' },
  info: { paddingHorizontal: 16, paddingBottom: 21 },
  face: { width: 66, height: 66, borderRadius: 33, borderWidth: 3, marginTop: -33 },
  button: { position: 'absolute', right: 14, bottom: 16, width: 94, height: 44, borderRadius: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 22, marginTop: 14 },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
});

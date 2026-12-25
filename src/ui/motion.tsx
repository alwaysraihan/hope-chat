/**
 * The app's motion, in one place, so every screen moves the same way.
 *
 *  - Things that move or grow use springs; fades use short timings.
 *  - Only transform and opacity are animated, on the UI thread, so lists keep scrolling smoothly.
 *  - Nothing loops for ever, except while something really is going on (typing).
 *  - With "Reduce motion" on, everything goes straight to its end state.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing, FadeInDown, ZoomIn, cancelAnimation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue,
  withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useColors } from '../context/ThemeContext';
import { haptic } from './haptics';

export const SPRING = {
  /** Letting go of something pressed: quick, one small bounce. */
  release: { damping: 14, stiffness: 380, mass: 0.6 },
  /** Something arriving that should be noticed. */
  pop: { damping: 13, stiffness: 240, mass: 0.7 },
  /** Panels and cards finding their place: no bounce. */
  settle: { damping: 26, stiffness: 260, mass: 0.8 },
} as const;

/** 0 at rest, 1 while pressed. For parts of a control that react by themselves (an icon, an arrow). */
export function usePressValue() {
  const p = useSharedValue(0);
  const handlers = useMemo(() => ({
    onPressIn: () => { p.value = withTiming(1, { duration: 90 }); },
    onPressOut: () => { p.value = withSpring(0, SPRING.release); },
  }), [p]);
  return { p, handlers };
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  /** Size while pressed. Large areas need less: 0.985 for a row, 0.92 for an icon. */
  scale?: number;
  /** Rests at an angle, like a note pinned to a board: "-1.2deg". */
  turn?: string;
  /** Colour that fades in over the background while pressed (rows). */
  tint?: string;
  /** A tap in the hand when it is pressed. */
  feel?: Parameters<typeof haptic>[0];
};

/** A Pressable that gives way under the finger and springs back. Do not put a transform in `style`. */
export function Press({ scale = 0.96, turn = '0deg', tint, feel, style, onPress, onPressIn, onPressOut, children, ...rest }: PressProps) {
  const { p, handlers } = usePressValue();
  const moved = useAnimatedStyle(() => ({ transform: [{ rotate: turn }, { scale: 1 - (1 - scale) * p.value }] }));
  const lit = useAnimatedStyle(() => ({ opacity: Math.max(0, p.value) }));
  return (
    <AnimatedPressable
      {...rest}
      onPress={onPress ? e => { if (feel) haptic(feel); onPress(e); } : undefined}
      onPressIn={e => { handlers.onPressIn(); onPressIn?.(e); }}
      onPressOut={e => { handlers.onPressOut(); onPressOut?.(e); }}
      style={[style, moved]}
    >
      {tint ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tint }, lit]} /> : null}
      {children}
    </AnimatedPressable>
  );
}

/** A plus that turns into a cross while what it opened is open. */
export function Turned({ on, children }: { on: boolean; children: React.ReactNode }) {
  const r = useSharedValue(0);
  useEffect(() => { r.value = withSpring(on ? 1 : 0, SPRING.release); }, [on, r]);
  const turned = useAnimatedStyle(() => ({ transform: [{ rotate: `${45 * r.value}deg` }] }));
  return <Animated.View style={turned}>{children}</Animated.View>;
}

/** Children of a sheet or card arriving one after the other. `i` is the place in the row; the wait stops growing at 10. */
export function Pop({ i = 0, from = 'zoom', style, children }: { i?: number; from?: 'zoom' | 'below'; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const entering = useMemo(() => {
    const wait = 40 + Math.min(i, 10) * 26;
    return (from === 'zoom' ? ZoomIn : FadeInDown).springify().damping(from === 'zoom' ? 14 : 20).stiffness(230).mass(0.7).delay(wait);
  }, [i, from]);
  return <Animated.View entering={entering} style={style}>{children}</Animated.View>;
}

/** Bumps its child when `value` changes, not when it first appears (a list scrolling past must stay calm). */
export function Bump({ value, children, style }: { value: unknown; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useSharedValue(1);
  const last = React.useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    s.value = withSequence(withTiming(1.28, { duration: 110 }), withSpring(1, SPRING.pop));
  }, [value, s]);
  const bumped = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={[style, bumped]}>{children}</Animated.View>;
}

function Ring({ t, at, size, color }: { t: SharedValue<number>; at: number; size: number; color: string }) {
  const grow = useAnimatedStyle(() => {
    const x = (t.value + at) % 1;
    return { opacity: t.value === 0 ? 0 : interpolate(x, [0, 0.15, 1], [0, 0.32, 0]), transform: [{ scale: 1 + x * 0.75 }] };
  });
  return <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color }, grow]} />;
}

/** Soft waves behind a round thing of `size`: "this is live" or "look here". They stop after `times`. */
export function Waves({ size, color, times = 5, active = true }: { size: number; color: string; times?: number; active?: boolean }) {
  const still = useReducedMotion();
  const t = useSharedValue(0);
  const on = active && !still;
  useEffect(() => {
    if (!on) return;
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: 1900, easing: Easing.linear }), times, false, () => { t.value = 0; });
    return () => { cancelAnimation(t); t.value = 0; };
  }, [on, times, t]);
  if (!on) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      <Ring t={t} at={0} size={size} color={color} />
      <Ring t={t} at={0.5} size={size} color={color} />
    </View>
  );
}

function Dot({ t, at, color, size }: { t: SharedValue<number>; at: number; color: string; size: number }) {
  const hop = useAnimatedStyle(() => {
    const x = (t.value + 1 - at) % 1;
    const up = interpolate(x, [0, 0.2, 0.4, 1], [0, 1, 0, 0]);
    return { opacity: 0.45 + up * 0.55, transform: [{ translateY: -up * size * 0.7 }] };
  });
  return <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, hop]} />;
}

/** Someone is typing. Runs for as long as it is on screen, which is as long as they type. */
export function TypingDots({ color, size = 5 }: { color: string; size?: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.linear }), -1);
    return () => cancelAnimation(t);
  }, [t]);
  return (
    <View style={styles.dots}>
      <Dot t={t} at={0} color={color} size={size} />
      <Dot t={t} at={0.16} color={color} size={size} />
      <Dot t={t} at={0.32} color={color} size={size} />
    </View>
  );
}

/** A phone or bell that swings once or twice after `delay`. */
export function Swing({ active, delay = 250, children, style }: { active: boolean; delay?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const r = useSharedValue(0);
  useEffect(() => {
    if (!active) return;
    const to = (deg: number) => withTiming(deg, { duration: 80 });
    r.value = withDelay(delay, withRepeat(withSequence(to(-13), to(11), to(-8), to(5), to(0), withTiming(0, { duration: 420 })), 2));
    return () => { cancelAnimation(r); r.value = 0; };
  }, [active, delay, r]);
  const swung = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[style, swung]}>{children}</Animated.View>;
}

/** Two or three choices in one track; the filled part slides to the chosen one. */
export function Segments<K extends string>({ items, value, onChange }: { items: { key: K; label: string; testID?: string }[]; value: K; onChange: (k: K) => void }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const each = w ? (w - 8) / items.length : 0;
  const at = Math.max(0, items.findIndex(i => i.key === value));
  const x = useSharedValue(at);
  useEffect(() => { x.value = withSpring(at, SPRING.settle); }, [at, x]);
  const slid = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * each }] }));
  return (
    <View accessibilityRole="tablist" onLayout={e => setW(e.nativeEvent.layout.width)} style={styles.track}>
      {each ? <Animated.View style={[styles.thumb, { width: each, backgroundColor: c.cardBg }, slid]} /> : null}
      {items.map(i => (
        <Pressable key={i.key} testID={i.testID} onPress={() => { if (i.key !== value) { haptic('select'); onChange(i.key); } }} accessibilityRole="tab" accessibilityState={{ selected: i.key === value }} style={styles.segment}>
          <Text numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '700', color: i.key === value ? c.textPrimary : c.textSecondary }}>{i.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Not a theme colour: over a chat's wallpaper those turn almost white, and the chosen part would not show.
  track: { backgroundColor: 'rgba(120,120,128,0.16)', flexDirection: 'row', height: 42, borderRadius: 21, padding: 4, marginHorizontal: 14, marginTop: 8, marginBottom: 6 },
  thumb: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: 17, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 14 },
});

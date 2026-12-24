import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing, cancelAnimation, interpolate, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Check, EyeOff } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';

/** One loop: rest, shake (0.10 to 0.42), hidden chats slide in (0.46), stay, slide out. */
const LOOP_MS = 4200;
const DROP = 46;

function Arcs({ flip }: { flip?: boolean }) {
  const c = useColors();
  return (
    <Svg width={26} height={64} style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Path d="M22 16 Q12 32 22 48" stroke={c.primary} strokeWidth={4} strokeLinecap="round" fill="none" />
      <Path d="M11 7 Q-4 32 11 57" stroke={c.primary} strokeOpacity={0.45} strokeWidth={4} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

function Line({ tint, short }: { tint: string; short?: boolean }) {
  return <View style={[s.line, { width: short ? '52%' : '80%', backgroundColor: tint }]} />;
}

/**
 * A small phone that shows the gesture: it rocks from side to side, then hidden chats slide in.
 * `done` is a real shake: the phone rocks once more and hidden chats stay open.
 * With Reduce Motion nothing moves: the end picture is shown.
 */
export default function ShakeDemo({ done, label, scale = 1 }: { done?: boolean; label: string; scale?: number }) {
  const c = useColors();
  const still = useReducedMotion();
  const loop = useSharedValue(0);
  const kick = useSharedValue(0);
  const open = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(loop);
    if (still) {
      open.value = 1;
      return;
    }
    if (done) {
      loop.value = 0;
      kick.value = withSequence(withTiming(1, { duration: 60 }), withTiming(-1, { duration: 90 }), withTiming(0.6, { duration: 80 }), withSpring(0));
      open.value = withSpring(1, { damping: 14, stiffness: 180 });
      return;
    }
    open.value = 0;
    loop.value = 0;
    loop.value = withRepeat(withTiming(1, { duration: LOOP_MS, easing: Easing.linear }), -1);
    return () => cancelAnimation(loop);
  }, [done, still, loop, kick, open]);

  const phone = useAnimatedStyle(() => {
    const t = (loop.value - 0.1) / 0.32;
    const wave = t > 0 && t < 1 ? Math.sin(t * Math.PI * 8) * Math.sin(t * Math.PI) : 0;
    const x = wave + kick.value;
    return { transform: [{ translateX: x * 13 }, { rotateZ: `${x * 9}deg` }] };
  });
  const arcs = useAnimatedStyle(() => ({ opacity: Math.max(Math.abs(kick.value), interpolate(loop.value, [0.08, 0.14, 0.38, 0.44], [0, 1, 1, 0], 'clamp')) }));
  const drop = useDerivedValue(() => Math.max(open.value, interpolate(loop.value, [0.46, 0.56, 0.9, 0.97], [0, 1, 1, 0], 'clamp')));
  const panel = useAnimatedStyle(() => ({ opacity: drop.value, transform: [{ translateY: (drop.value - 1) * DROP }] }));
  const list = useAnimatedStyle(() => ({ transform: [{ translateY: drop.value * DROP }] }));

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: 212 * scale, height: 216 * scale, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[s.stage, { transform: [{ scale }] }]}>
        <Animated.View style={arcs}><Arcs /></Animated.View>
        <Animated.View style={[s.phone, { backgroundColor: c.cardBg, borderColor: c.textPrimary }, phone]}>
          <View style={[s.notch, { backgroundColor: c.textPrimary }]} />
          <View style={s.screen}>
            <Animated.View style={[s.panel, { backgroundColor: c.primaryTint }, panel]}>
              <View style={[s.dot, { backgroundColor: c.primary }]}>
                {done ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : <EyeOff size={13} color="#FFFFFF" />}
              </View>
              <View style={s.lines}><Line tint={c.primary} /><Line tint={c.primary} short /></View>
            </Animated.View>
            <Animated.View style={list}>
              {[0, 1, 2, 3].map(i => (
                <View key={i} style={s.row}>
                  <View style={[s.dot, { backgroundColor: c.surface2 }]} />
                  <View style={s.lines}><Line tint={c.surface2} /><Line tint={c.surface2} short /></View>
                </View>
              ))}
            </Animated.View>
          </View>
        </Animated.View>
        <Animated.View style={arcs}><Arcs flip /></Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  stage: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  phone: { width: 118, height: 196, borderRadius: 26, borderWidth: 4, paddingTop: 8, overflow: 'hidden' },
  notch: { width: 34, height: 8, borderRadius: 4, alignSelf: 'center', marginBottom: 8 },
  screen: { flex: 1, paddingHorizontal: 8, overflow: 'hidden' },
  panel: { position: 'absolute', top: 0, left: 6, right: 6, height: DROP - 6, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 38, paddingHorizontal: 4 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  lines: { flex: 1, gap: 5 },
  line: { height: 5, borderRadius: 3 },
});

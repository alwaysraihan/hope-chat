/**
 * The Hopechat wordmark in the Chats header.
 * - The first time the list loads it goes faint and fills back once from left to right, like Hopenity's RefreshingLogo.
 *   After that it rests: at most one sweep in ten minutes, however often the list refreshes.
 * - A tap wiggles it, throws a small pink burst (a different one each time) and scrolls the list to the top.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Heart, Sparkle } from 'lucide-react-native';
import { useT } from '../../hooks/useT';
import { BRAND_PINK, burstFor, type Burst } from '../../utils/wordmarkPlay';

const WORDMARK = require('../../assets/hopechat-wordmark.png');
const HEIGHT = 30;
const WIDTH = HEIGHT * (1453 / 409);
export const SWEEP_MS = 650;
const REST_MS = 10 * 60_000;
/** Outside the component: coming back to Home is not a first time. */
let lastSweep = 0;
const BURST_MS = 650;

function Particle({ spec, color = BRAND_PINK }: { spec: Burst['particles'][number]; color?: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: BURST_MS, easing: Easing.out(Easing.cubic) });
  }, [p]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - p.value * p.value,
    transform: [{ translateX: spec.dx * p.value }, { translateY: spec.dy * p.value }, { scale: 0.4 + 0.6 * p.value }],
  }));
  const Icon = spec.shape === 'heart' ? Heart : Sparkle;
  return (
    <Animated.View pointerEvents="none" style={[styles.particle, style]}>
      <Icon size={spec.size} color={color} fill={color} />
    </Animated.View>
  );
}

export default function Wordmark({ refreshing = false, onPress, tint }: { refreshing?: boolean; onPress?: () => void; /** One colour for the artwork, on a coloured bar. */ tint?: string }) {
  const image = [styles.image, tint ? { tintColor: tint } : null];
  const t = useT();
  const reduceMotion = useReducedMotion();

  // ── Refresh sweep ──
  const fill = useSharedValue(1);
  const faint = useSharedValue(1);
  const [sweeping, setSweeping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!refreshing || reduceMotion || timer.current || Date.now() - lastSweep < REST_MS) return;
    lastSweep = Date.now();
    setSweeping(true);
    faint.value = withTiming(0.22, { duration: 120 });
    fill.value = 0;
    fill.value = withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.cubic) });
    timer.current = setTimeout(() => {
      timer.current = null;
      faint.value = withTiming(1, { duration: 180 });
      setSweeping(false);
    }, SWEEP_MS);
  }, [refreshing, reduceMotion, fill, faint]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); timer.current = null; }, []);

  // ── Tap play ──
  const rotate = useSharedValue(0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const lift = useSharedValue(0);
  const taps = useRef(0);
  const [burst, setBurst] = useState<{ id: number; spec: Burst } | null>(null);
  useEffect(() => {
    if (!burst) return undefined;
    const done = setTimeout(() => setBurst(null), BURST_MS);
    return () => clearTimeout(done);
  }, [burst]);

  const press = () => {
    onPress?.();
    if (reduceMotion) return;
    const n = taps.current++;
    const spec = burstFor(n);
    setBurst({ id: n, spec });
    [rotate, scaleX, scaleY, lift].forEach(v => cancelAnimation(v));
    const spring = { damping: 7, stiffness: 260, mass: 0.6 };
    const kick = { duration: 90 };
    if (spec.move === 'wiggle') {
      rotate.value = withSequence(withTiming(-7, kick), withTiming(6, kick), withSpring(0, spring));
    } else if (spec.move === 'jelly') {
      scaleX.value = withSequence(withTiming(1.16, kick), withSpring(1, spring));
      scaleY.value = withSequence(withTiming(0.84, kick), withSpring(1, spring));
    } else {
      lift.value = withSequence(withTiming(-7, kick), withSpring(0, spring));
    }
  };

  const playStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.value }, { rotate: `${rotate.value}deg` }, { scaleX: scaleX.value }, { scaleY: scaleY.value }],
  }));
  const faintStyle = useAnimatedStyle(() => ({ opacity: faint.value }));
  const fillStyle = useAnimatedStyle(() => ({ width: WIDTH * fill.value }));

  return (
    <Pressable
      onPress={press}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t.home_logo_label}
      style={styles.box}
    >
      <Animated.View style={playStyle}>
        <Animated.View style={faintStyle}>
          <Image source={WORDMARK} style={image} resizeMode="contain" />
        </Animated.View>
        {sweeping ? (
          <Animated.View style={[styles.reveal, fillStyle]}>
            <Image source={WORDMARK} style={image} resizeMode="contain" />
          </Animated.View>
        ) : null}
      </Animated.View>
      {burst ? (
        <View key={burst.id} pointerEvents="none" style={styles.origin}>
          {burst.spec.particles.map((spec, i) => <Particle key={i} spec={spec} color={tint} />)}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { width: WIDTH, height: HEIGHT, zIndex: 2 },
  image: { width: WIDTH, height: HEIGHT },
  reveal: { position: 'absolute', left: 0, top: 0, height: HEIGHT, overflow: 'hidden' },
  origin: { position: 'absolute', left: WIDTH / 2, top: HEIGHT / 2 },
  particle: { position: 'absolute', left: -7, top: -7 },
});

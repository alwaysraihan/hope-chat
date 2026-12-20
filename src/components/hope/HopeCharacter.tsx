import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing, type SharedValue, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';

const INK = '#3A0D22';
const ease = Easing.inOut(Easing.ease);
const fill = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 } as const;

/** Where the finger is, seen from Hope's face: x and y from -1 to 1, `on` fades between looking at it and idling. */
export type HopeGaze = { x: SharedValue<number>; y: SharedValue<number>; on: SharedValue<number> };

/**
 * Hope: a soft chat bubble in Hopenity pink with a small sprout. It breathes, blinks at uneven
 * intervals and glances around, or looks at the finger when given a `gaze`. `cheer` goes up by one
 * for each little celebration: a hop and happy eyes, then back to looking around. Drawn in a 100-unit box so one component works at any size.
 * Still when Reduce Motion is on, or when `still` is set.
 */
export default function HopeCharacter({ size, cheer = 0, gaze, tiny, still }: { size: number; cheer?: number; gaze?: HopeGaze; tiny?: boolean; still?: boolean }) {
  const reduced = useReducedMotion();
  const quiet = reduced || still;
  const u = size / 100;
  const float = useSharedValue(0);
  const blink = useSharedValue(1);
  const look = useSharedValue(0);
  const hop = useSharedValue(0);
  const [happy, setHappy] = useState(false);

  useEffect(() => {
    if (quiet) return undefined;
    float.value = withRepeat(withTiming(1, { duration: 1800, easing: ease }), -1, true);
    // One blink, then a quick double later in the cycle.
    const shut = () => withSequence(withTiming(0.08, { duration: 90 }), withTiming(1, { duration: 110 }));
    blink.value = withRepeat(withSequence(withDelay(2500, shut()), withDelay(2600, shut()), withDelay(160, shut()), withDelay(400, withTiming(1, { duration: 1 }))), -1);
    // Glances: dart, hold, return.
    look.value = withRepeat(
      withSequence(withDelay(1500, withTiming(-1, { duration: 260 })), withDelay(1500, withTiming(0, { duration: 260 })), withDelay(1400, withTiming(1, { duration: 260 })), withDelay(1400, withTiming(0, { duration: 260 })), withDelay(2100, withTiming(0, { duration: 1 }))),
      -1,
    );
    return () => { [float, blink, look].forEach(cancelAnimation); blink.value = 1; /* never rest mid-blink */ };
  }, [quiet, float, blink, look]);

  useEffect(() => {
    if (!cheer) return undefined;
    setHappy(true);
    const t = setTimeout(() => setHappy(false), 1400);
    if (!quiet) hop.value = withSequence(withTiming(2, { duration: 260 }), withTiming(-16, { duration: 270, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 370, easing: Easing.bounce }));
    return () => clearTimeout(t);
  }, [cheer, quiet, hop]);

  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: (hop.value - 6 * float.value) * u }, { scaleX: 1.015 - 0.025 * float.value }, { scaleY: 0.985 + 0.025 * float.value }],
  }));
  const ground = useAnimatedStyle(() => ({ opacity: 1 - 0.4 * float.value, transform: [{ scaleX: 1 - 0.22 * float.value }] }));
  const sprout = useAnimatedStyle(() => ({ transformOrigin: '50% 100%', transform: [{ rotate: `${-7 + 14 * float.value}deg` }] }));
  // The finger wins over the idle glance while it is down; both blend so nothing jumps.
  const mix = (idle: number, finger: number) => { 'worklet'; const on = gaze ? gaze.on.value : 0; return (idle * (1 - on) + finger * on) * u; };
  const face = useAnimatedStyle(() => {
    const l = look.value;
    return { transform: [{ translateX: mix(l * 4, (gaze?.x.value ?? 0) * 7) }, { translateY: mix((l > 0 ? -2 : 1) * Math.abs(l), (gaze?.y.value ?? 0) * 5) }] };
  });
  const eye = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.value }] }));
  const pupil = useAnimatedStyle(() => {
    const l = look.value;
    return { transform: [{ translateX: mix(l * 3, (gaze?.x.value ?? 0) * 3.4) }, { translateY: mix((l > 0 ? -3 : 1) * Math.abs(l), (gaze?.y.value ?? 0) * 4.6) }] };
  });

  const eyeAt = (left: number) => (
    <Animated.View style={[{ position: 'absolute', left: left * u, top: 30 * u, width: 17 * u, height: 22 * u, borderRadius: 11 * u, backgroundColor: '#fff', overflow: 'hidden' }, eye]}>
      <Animated.View style={[{ position: 'absolute', left: 3.5 * u, top: 6 * u, width: 10 * u, height: 12 * u, borderRadius: 6 * u, backgroundColor: INK }, pupil]}>
        <View style={{ position: 'absolute', right: 1.8 * u, top: 2 * u, width: 3.6 * u, height: 3.6 * u, borderRadius: 2 * u, backgroundColor: '#fff' }} />
      </Animated.View>
    </Animated.View>
  );

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {tiny ? null : (
        <Animated.View style={[{ position: 'absolute', left: 22 * u, right: 22 * u, bottom: -13 * u, height: 7 * u }, ground]}>
          <Svg width="100%" height="100%" viewBox="0 0 56 7" preserveAspectRatio="none">
            <Defs><RadialGradient id="hpGround" cx="50%" cy="50%" rx="50%" ry="50%"><Stop offset="0" stopColor="#FF4E8C" stopOpacity={0.35} /><Stop offset="1" stopColor="#FF4E8C" stopOpacity={0} /></RadialGradient></Defs>
            <Ellipse cx={28} cy={3.5} rx={28} ry={3.5} fill="url(#hpGround)" />
          </Svg>
        </Animated.View>
      )}
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 10 * u, height: 90 * u }, body]}>
        <Animated.View style={[{ position: 'absolute', left: 34 * u, top: -15 * u, width: 32 * u, height: 17 * u }, sprout]}>
          <Svg width="100%" height="100%" viewBox="0 0 32 17">
            <Defs><LinearGradient id="hpLeaf" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FF9DBE" /><Stop offset="1" stopColor="#FF4E8C" /></LinearGradient></Defs>
            <Path d="M16 17 L16 6" stroke="#E0336F" strokeWidth={3} strokeLinecap="round" />
            <Path d="M15.5 8 C9 8.5 4 6 3 0.5 C10 0 15 2 15.5 8 Z" fill="url(#hpLeaf)" />
            <Path d="M16.5 8 C23 8.5 28 6 29 0.5 C22 0 17 2 16.5 8 Z" fill="url(#hpLeaf)" />
          </Svg>
        </Animated.View>
        <View style={fill}>
          <Svg width="100%" height="100%" viewBox="0 0 100 96" style={{ height: 96 * u }}>
            <Defs>
              <RadialGradient id="hpBody" cx="34%" cy="26%" rx="78%" ry="82%" fx="34%" fy="26%">
                <Stop offset="0" stopColor="#FFC2D8" /><Stop offset="0.24" stopColor="#FF7FAA" /><Stop offset="0.58" stopColor="#FF4E8C" /><Stop offset="1" stopColor="#D9286A" />
              </RadialGradient>
            </Defs>
            <Path d="M19 78 L33 78 L13 96 Z" fill="#D9286A" stroke="#D9286A" strokeWidth={3} strokeLinejoin="round" />
            <Path d="M50 0 C80 0 100 22 100 50 C100 76 80 90 50 90 C20 90 0 76 0 50 C0 22 20 0 50 0 Z" fill="url(#hpBody)" />
            {tiny ? null : <Ellipse cx={32} cy={16} rx={12} ry={5.5} fill="#fff" fillOpacity={0.42} transform="rotate(-24 32 16)" />}
            {tiny ? null : <Ellipse cx={19.5} cy={54.5} rx={6.5} ry={3.5} fill="#C21857" fillOpacity={0.3} />}
            {tiny ? null : <Ellipse cx={80.5} cy={54.5} rx={6.5} ry={3.5} fill="#C21857" fillOpacity={0.3} />}
          </Svg>
        </View>
        {happy ? (
          <View style={fill}>
            <Svg width="100%" height="100%" viewBox="0 0 100 90">
              <Path d="M28 45 Q35.5 32 43 45 M57 45 Q64.5 32 72 45" stroke={INK} strokeWidth={3.6} strokeLinecap="round" fill="none" />
              <Path d="M42 55 H58 Q57 65 50 65 Q43 65 42 55 Z" fill={INK} />
            </Svg>
          </View>
        ) : (
          <Animated.View style={[fill, face]}>
            {eyeAt(27)}
            {eyeAt(56)}
            <View style={{ position: 'absolute', left: 43 * u, top: 54 * u, width: 14 * u, height: 8 * u }}>
              <Svg width="100%" height="100%" viewBox="0 0 14 8"><Path d="M2 2 Q7 8 12 2" stroke={INK} strokeWidth={2.8} strokeLinecap="round" fill="none" /></Svg>
            </View>
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

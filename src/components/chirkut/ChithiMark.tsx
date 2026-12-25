/** Chithi's own mark: a sealed pink envelope. Stands where a person's photo would, so a letter is known at a glance. */
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import WaxSeal from './WaxSeal';
import { useLightMotion } from './useLightMotion';

export default function ChithiMark({ size = 54, nudge }: { size?: number; /** A few small tilts, asking to be opened; then it rests. */ nudge?: boolean }) {
  const { light } = useLightMotion();
  const tilt = useSharedValue(0);
  useEffect(() => {
    if (!nudge || light) return;
    const to = (deg: number, ms = 110) => withTiming(deg, { duration: ms });
    tilt.value = withDelay(900, withRepeat(withSequence(to(-9), to(8), to(-5), to(3), to(0), to(0, 2600)), 3));
    return () => { cancelAnimation(tilt); tilt.value = 0; };
  }, [nudge, light, tilt]);
  const moving = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }));
  const w = size * 0.62;
  const h = w * 0.7;
  return (
    <View style={{ width: size, height: size }}>
      <LinearGradient colors={['#FF8DB6', '#FF4E8C']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} />
      <Animated.View style={[styles.middle, moving]}>
        <Svg width={w} height={h} viewBox="0 0 100 70">
          <Path d="M6 0H94a6 6 0 0 1 6 6V64a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6A6 6 0 0 1 6 0Z" fill="#FFF8F0" />
          <Path d="M2 67 L42 32 M98 67 L58 32" stroke="#EBCFC0" strokeWidth={3} strokeLinecap="round" />
          <Path d="M2 2 L46 40 Q50 43 54 40 L98 2 Q96 0 94 0H6Q4 0 2 2Z" fill="#FFE9DB" stroke="#EBCFC0" strokeWidth={2.5} />
        </Svg>
        <View style={{ position: 'absolute', left: size / 2 - size * 0.13, top: size / 2 - size * 0.09 }}><WaxSeal size={size * 0.26} /></View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ middle: { flex: 1, alignItems: 'center', justifyContent: 'center' } });

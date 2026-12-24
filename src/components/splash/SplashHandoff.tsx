/**
 * Draws the native splash again in JS, pixel for pixel, lets go of the native one, then opens into the app:
 * the mark dips, swells and the whole splash fades. It starts the moment the first screen exists, never takes touches,
 * and steps aside at once for an incoming call, a link or "reduce motion".
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Appearance, AppState, Image, Linking, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BootSplash from 'react-native-bootsplash';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { onSplashReady } from './splashSignal';

/** Safety net only: if the first screen never reports in, let go of the splash anyway. */
export const SPLASH_CAP_MS = 6000;
export const SPLASH_ANIM_MS = 400;

const LOGO = require('../../../assets/splash/logo.png');
// Android's splash and the iOS launch storyboard use different brand artwork sizes.
const BRAND = Platform.OS === 'ios'
  ? { light: require('../../../assets/splash/brand-ios.png'), dark: require('../../../assets/splash/brand-ios-dark.png'), width: 200, height: 56 }
  : { light: require('../../../assets/splash/brand-android.png'), dark: require('../../../assets/splash/brand-android-dark.png'), width: 200, height: 80 };

export default function SplashHandoff() {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  // The native splash follows the phone's appearance, not the in-app theme.
  const [dark] = useState(() => Appearance.getColorScheme() === 'dark');
  const [done, setDone] = useState(false);
  const scale = useSharedValue(1);
  const veil = useSharedValue(1);
  const drawn = useRef(0);
  const waiting = useRef<(() => void) | null>(null);
  const finished = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  const finish = useCallback((fade: boolean) => {
    if (finished.current) return;
    finished.current = true;
    void BootSplash.hide({ fade })?.catch(() => {});
    setDone(true);
  }, []);

  const run = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    const reveal = () => {
      scale.value = withSequence(
        withTiming(0.9, { duration: 120, easing: Easing.out(Easing.quad) }),
        withTiming(1.35, { duration: SPLASH_ANIM_MS - 120, easing: Easing.in(Easing.cubic) }),
      );
      veil.value = withDelay(170, withTiming(0, { duration: SPLASH_ANIM_MS - 170 }));
      later(() => setDone(true), SPLASH_ANIM_MS);
    };
    Promise.resolve(BootSplash.hide({ fade: false })).then(reveal, reveal);
  }, [scale, veil]);

  useEffect(() => {
    const all = timers.current;
    later(() => { finish(false); setDone(true); }, SPLASH_CAP_MS);
    const off = onSplashReady(skip => {
      if (skip || AppState.currentState === 'background') return finish(false);
      if (reduceMotion) return finish(true);
      const go = () => {
        waiting.current = null;
        // Opened by a link: get out of the way. The answer is quick; do not wait long for it.
        let answered = false;
        const decide = (url: string | null | undefined) => {
          if (answered) return;
          answered = true;
          if (url) finish(false); else run();
        };
        later(() => decide(null), 80);
        Promise.resolve(Linking.getInitialURL()).then(decide, () => decide(null));
      };
      if (drawn.current >= 2) return go();
      waiting.current = go;
      later(() => waiting.current?.(), 150);
    });
    return () => {
      off();
      all.forEach(clearTimeout);
    };
  }, [finish, run, reduceMotion]);

  const onDrawn = () => {
    drawn.current += 1;
    if (drawn.current >= 2) waiting.current?.();
  };

  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.value }));
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  if (done) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: dark ? '#0B0B0F' : '#FFFFFF' }, veilStyle]}
    >
      <Animated.View style={logoStyle}>
        <Image source={LOGO} style={styles.logo} fadeDuration={0} onLoadEnd={onDrawn} />
      </Animated.View>
      <View style={[styles.brand, { bottom: Platform.OS === 'ios' ? insets.bottom + 24 : 60 }]}>
        <Image
          source={dark ? BRAND.dark : BRAND.light}
          style={{ width: BRAND.width, height: BRAND.height }}
          resizeMode="contain"
          fadeDuration={0}
          onLoadEnd={onDrawn}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', zIndex: 100, elevation: 100 },
  logo: { width: 96, height: 96 },
  brand: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});

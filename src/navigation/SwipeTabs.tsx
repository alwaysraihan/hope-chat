/**
 * Android's main tabs as a sideways pager (after Hopenity's SwipeTabNavigator): the next tab follows the finger,
 * the drag runs on the UI thread, and the navigation state changes only once the page has settled.
 * Tabs are still built on first use; a neighbour is built when a drag towards it starts.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  CommonActions,
  TabRouter,
  createNavigatorFactory,
  useNavigationBuilder,
} from '@react-navigation/native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { TabPan, railHeld } from '../components/tabs/SwipeRail';
import { useColors } from '../context/ThemeContext';
import { TAB_SWIPE, dragOffset, swipeTarget } from '../utils/tabSwipe';

const SETTLE = { duration: 220, easing: Easing.out(Easing.cubic) };
const dismissKeyboard = () => Keyboard.dismiss();

type Props = Record<string, any> & {
  tabBar: (props: any) => React.ReactNode;
};

function SwipeTabNavigator({ tabBar, ...options }: Props) {
  const { state, navigation, descriptors, NavigationContent } = useNavigationBuilder(TabRouter, options as any) as any;
  const { width } = useWindowDimensions();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const { index, routes } = state;
  const count: number = routes.length;

  const [loaded, setLoaded] = useState<string[]>(() => [routes[index].key]);
  const focusedKey: string = routes[index].key;
  if (!loaded.includes(focusedKey)) setLoaded([...loaded, focusedKey]);

  const x = useSharedValue(-index * width);
  /** The tab bar's highlight, in pages: follows the finger, fades across on a tab press. */
  const indicator: SharedValue<number> = useSharedValue(index);
  const from = useSharedValue(index);
  const dragging = useSharedValue(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  // A tab press (or any navigate that is not a swipe) shows the page at once, as before.
  useEffect(() => {
    // A second drag that began on this very page keeps the finger.
    if (dragging.value && from.value === index) return;
    cancelAnimation(x);
    x.value = -index * width;
    indicator.value = withTiming(index, { duration: 220 });
    dragging.value = false;
  }, [index, width, x, indicator, dragging, from]);

  const mount = useCallback((target: number) => {
    const key = stateRef.current.routes[target]?.key;
    if (key) setLoaded(prev => (prev.includes(key) ? prev : [...prev, key]));
  }, []);

  const settleOn = useCallback(
    (target: number) => {
      const s = stateRef.current;
      const route = s.routes[target];
      if (!route || target === s.index) return;
      navigation.dispatch({ ...CommonActions.navigate(route.name, undefined, { merge: true }), target: s.key });
    },
    [navigation],
  );

  // Kept stable: rebuilding the gesture while a finger is down would cancel that drag.
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .maxPointers(1)
        .activeOffsetX([-TAB_SWIPE.activeX, TAB_SWIPE.activeX])
        .failOffsetY([-TAB_SWIPE.failY, TAB_SWIPE.failY])
        .hitSlop({ left: -TAB_SWIPE.edge, right: -TAB_SWIPE.edge })
        .onStart(e => {
          if (railHeld.value || width <= 0) return;
          cancelAnimation(x);
          cancelAnimation(indicator);
          dragging.value = true;
          from.value = Math.round(-x.value / width);
          const next = from.value + (e.translationX < 0 ? 1 : -1);
          if (next >= 0 && next < count) runOnJS(mount)(next);
          runOnJS(dismissKeyboard)();
        })
        .onUpdate(e => {
          if (!dragging.value || reduceMotion) return;
          x.value = dragOffset(from.value, e.translationX, width, count);
          indicator.value = -x.value / width;
        })
        .onEnd((e, success) => {
          if (!dragging.value) return;
          const start = from.value;
          const target = success === false ? start : swipeTarget(start, e.translationX, e.velocityX, width, count);
          const timing = reduceMotion ? { duration: 0 } : SETTLE;
          indicator.value = withTiming(target, timing);
          x.value = withTiming(-target * width, timing, () => {
            dragging.value = false;
            if (target !== start) runOnJS(settleOn)(target);
          });
        }),
    [width, count, reduceMotion, x, indicator, from, dragging, mount, settleOn],
  );

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <NavigationContent>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <GestureDetector gesture={pan}>
          <View style={styles.viewport} collapsable={false}>
            <TabPan.Provider value={pan}>
            <Animated.View style={[styles.row, { width: width * count }, rowStyle]}>
              {routes.map((route: { key: string }, i: number) => (
                <View
                  key={route.key}
                  style={{ width, backgroundColor: colors.background }}
                  collapsable={false}
                  accessibilityElementsHidden={i !== index}
                  importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}
                >
                  {loaded.includes(route.key) || i === index ? descriptors[route.key].render() : null}
                </View>
              ))}
            </Animated.View>
            </TabPan.Provider>
          </View>
        </GestureDetector>
        {tabBar({ state, navigation, descriptors, indicator })}
      </View>
    </NavigationContent>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  viewport: { flex: 1, overflow: 'hidden' },
  row: { flex: 1, flexDirection: 'row' },
});

export const createSwipeTabNavigator = createNavigatorFactory(SwipeTabNavigator);

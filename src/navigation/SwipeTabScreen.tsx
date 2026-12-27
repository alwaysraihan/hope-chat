/**
 * iOS keeps the system (Liquid Glass) tab bar, which cannot be paged. Here the screen leans with the finger and a
 * clear sideways swipe selects the neighbouring tab; the system bar follows the selection.
 */
import React, { useCallback, useMemo } from 'react';
import { Keyboard, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { TabPan, railHeld } from '../components/tabs/SwipeRail';
import { useColors } from '../context/ThemeContext';
import { TAB_SWIPE, swipeTarget } from '../utils/tabSwipe';

const dismissKeyboard = () => Keyboard.dismiss();

export default function SwipeTabScreen({ children, navigation, routeName, order }: {
  children: React.ReactNode;
  navigation: { navigate: (name: never) => void };
  routeName: string;
  order: readonly string[];
}) {
  const { width } = useWindowDimensions();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const index = order.indexOf(routeName);
  const count = order.length;
  const x = useSharedValue(0);
  const taken = useSharedValue(false);

  const go = useCallback((i: number) => navigation.navigate(order[i] as never), [navigation, order]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .maxPointers(1)
        .activeOffsetX([-TAB_SWIPE.activeX, TAB_SWIPE.activeX])
        .failOffsetY([-TAB_SWIPE.failY, TAB_SWIPE.failY])
        .hitSlop({ left: -TAB_SWIPE.edge, right: -TAB_SWIPE.edge })
        .onStart(() => {
          taken.value = !railHeld.value;
          if (taken.value) runOnJS(dismissKeyboard)();
        })
        .onUpdate(e => {
          if (!taken.value || reduceMotion) return;
          const atEnd = (index === 0 && e.translationX > 0) || (index === count - 1 && e.translationX < 0);
          x.value = atEnd ? 0 : e.translationX * 0.35;
        })
        .onEnd(e => {
          if (!taken.value) return;
          const target = swipeTarget(index, e.translationX, e.velocityX, width, count);
          if (target !== index) runOnJS(go)(target);
        })
        .onFinalize(() => {
          x.value = withTiming(0, { duration: reduceMotion ? 0 : 180 });
        }),
    [index, count, width, reduceMotion, go, x, taken],
  );

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ flex: 1, backgroundColor: colors.background }, style]} collapsable={false}>
        <TabPan.Provider value={pan}>{children}</TabPan.Provider>
      </Animated.View>
    </GestureDetector>
  );
}

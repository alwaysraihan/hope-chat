import React, { createContext, forwardRef, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  FlatList, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions,
  type FlatListProps, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps, type StyleProp, type ViewStyle,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing, SlideInDown, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useLanguage } from '../context/LanguageContext';
import { skipWhileClosed } from './skipWhileClosed';

const RISE = SlideInDown.duration(280).easing(Easing.out(Easing.cubic));
const BACK = { damping: 26, stiffness: 260, mass: 0.8 };

type Sheet = { pan: ReturnType<typeof Gesture.Pan>; touchingList: SharedValue<boolean>; scrollY: SharedValue<number>; close: () => void };
const SheetContext = createContext<Sheet | null>(null);

type Props = { visible: boolean; onClose: () => void; onDismiss?: () => void; children: React.ReactNode };

/**
 * Shell for every bottom sheet. It closes by dragging down, tapping outside, or Back (Android), so sheets
 * need no cross button. The dim covers the whole screen, behind the sheet too, so rounded corners never
 * show the bright page. The sheet stays above the keyboard.
 *
 * Inside a sheet, anything that scrolls up and down must be a SheetScrollView or SheetFlatList: the drag
 * then only takes over when the list is already at its top.
 */
function SheetModal({ visible, onClose, onDismiss, children }: Props) {
  const { height } = useWindowDimensions();
  const y = useSharedValue(0);
  const touchingList = useSharedValue(false);
  const scrollY = useSharedValue(0);
  const listMoves = useSharedValue(false);

  const latest = useRef({ visible, onClose });
  latest.current = { visible, onClose };
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useLayoutEffect(() => {
    if (!visible) return;
    clearTimeout(timer.current);
    y.value = 0;
    scrollY.value = 0;
    touchingList.value = false;
  }, [visible, y, scrollY, touchingList]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const close = useCallback(() => latest.current.onClose(), []);
  const swipedAway = useCallback(() => {
    latest.current.onClose();
    // A sheet that must stay open for now (a payment being confirmed) comes back up.
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (latest.current.visible) y.value = withSpring(0, BACK);
    }, 350);
  }, [y]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(10)
        .failOffsetY(-10)
        .failOffsetX([-18, 18])
        // Decided once per touch: a drag that scrolls the list back to its top must not then grab the sheet.
        .onStart(() => { listMoves.value = touchingList.value && scrollY.value > 0.5; })
        .onUpdate(e => {
          if (listMoves.value) return;
          y.value = Math.max(0, e.translationY - 10);
        })
        .onEnd(e => {
          if (y.value > 110 || (y.value > 12 && e.velocityY > 800)) {
            y.value = withTiming(height, { duration: 200, easing: Easing.out(Easing.quad) }, done => {
              if (done) runOnJS(swipedAway)();
            });
          } else {
            y.value = withSpring(0, BACK);
          }
        })
        .onFinalize((_e, ok) => {
          touchingList.value = false;
          if (!ok && y.value > 0) y.value = withSpring(0, BACK);
        }),
    [height, swipedAway, y, scrollY, touchingList, listMoves],
  );
  const sheet = useMemo(() => ({ pan, touchingList, scrollY, close }), [pan, touchingList, scrollY, close]);

  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const dimmed = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, height * 0.7], [1, 0], 'clamp') }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={onDismiss} accessibilityViewIsModal statusBarTranslucent navigationBarTranslucent>
      {/* A modal is its own window on Android, so gestures need their own root. */}
      <GestureHandlerRootView style={styles.fill}>
        {/* Hidden from screen readers: it spans the screen and would cover the sheet's own buttons.
            They leave with the handle, the escape gesture (iOS) or Back (Android). */}
        <Animated.View style={[StyleSheet.absoluteFill, dimmed]}>
          <Pressable style={[StyleSheet.absoluteFill, styles.dim]} onPress={onClose} accessible={false} importantForAccessibility="no" />
        </Animated.View>
        <KeyboardAvoidingView behavior="padding" style={styles.fill} pointerEvents="box-none">
          <Animated.View entering={RISE} style={styles.fill} pointerEvents="box-none" onAccessibilityEscape={onClose}>
            <GestureDetector gesture={pan}>
              <Animated.View style={[styles.dock, moved]} pointerEvents="box-none">
                <SheetContext.Provider value={sheet}>{children}</SheetContext.Provider>
              </Animated.View>
            </GestureDetector>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

export default React.memo(SheetModal, skipWhileClosed);

/** The short bar on top of a sheet. Screen readers get it as the Close button. */
export function SheetHandle({ style }: { style?: StyleProp<ViewStyle> }) {
  const sheet = useContext(SheetContext);
  const { lang } = useLanguage();
  return (
    <Pressable
      onPress={sheet?.close}
      accessibilityRole="button"
      accessibilityLabel={lang === 'bn' ? 'বন্ধ করো' : 'Close'}
      hitSlop={{ top: 8, bottom: 8, left: 60, right: 60 }}
      style={[styles.handle, style, styles.handleLook]}
    />
  );
}

/** Lets a list share its touches with the sheet's drag. `alone` keeps them: for wheels, where down means scroll. */
function useSharedScroll(onScroll: ScrollViewProps['onScroll'], alone?: boolean) {
  const sheet = useContext(SheetContext);
  const gesture = useMemo(() => {
    if (!sheet) return null;
    const { pan, touchingList, scrollY } = sheet;
    const native = Gesture.Native()
      .onBegin(() => {
        touchingList.value = true;
        if (alone) scrollY.value = 1;
      })
      // The list can begin after the sheet's drag has already given up (scrolling up). Without this the
      // next swipe, anywhere on the sheet, still counted as one on the list and was ignored.
      .onFinalize(() => { touchingList.value = false; });
    return native.simultaneousWithExternalGesture(pan);
  }, [sheet, alone]);
  const track = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (sheet && !alone) sheet.scrollY.value = e.nativeEvent.contentOffset.y;
      onScroll?.(e);
    },
    [sheet, alone, onScroll],
  );
  return { gesture, track };
}

type Alone = { alone?: boolean };

/** A plain ScrollView outside a sheet; inside one, dragging down from its top moves the sheet. */
export const SheetScrollView = forwardRef<React.ComponentRef<typeof ScrollView>, ScrollViewProps & Alone>(({ alone, onScroll, ...rest }, ref) => {
  const { gesture, track } = useSharedScroll(onScroll, alone);
  if (!gesture) return <ScrollView ref={ref} onScroll={onScroll} {...rest} />;
  return (
    <GestureDetector gesture={gesture}>
      <ScrollView ref={ref} bounces={!!alone} overScrollMode="never" scrollEventThrottle={16} {...rest} onScroll={track} />
    </GestureDetector>
  );
});

function SheetFlatListInner<T>({ alone, onScroll, ...rest }: FlatListProps<T> & Alone, ref: React.ForwardedRef<FlatList<T>>) {
  const { gesture, track } = useSharedScroll(onScroll as ScrollViewProps['onScroll'], alone);
  if (!gesture) return <FlatList ref={ref} onScroll={onScroll} {...rest} />;
  return (
    <GestureDetector gesture={gesture}>
      <FlatList ref={ref} bounces={!!alone} overScrollMode="never" scrollEventThrottle={16} {...rest} onScroll={track} />
    </GestureDetector>
  );
}
/** Same as SheetScrollView, for long lists. */
export const SheetFlatList = forwardRef(SheetFlatListInner) as <T>(p: FlatListProps<T> & Alone & { ref?: React.Ref<FlatList<T>> }) => React.ReactElement;

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(0,0,0,0.45)' },
  fill: { flex: 1 },
  dock: { flex: 1, justifyContent: 'flex-end' },
  handle: { alignSelf: 'center' },
  // The same on every sheet, and seen on both light and dark ones.
  handleLook: { width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(127,127,137,0.45)' },
});

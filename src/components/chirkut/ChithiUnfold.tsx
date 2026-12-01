/**
 * A letter that arrives folded in four and opens like paper:
 * the folded packet settles, the right half swings open, then the bottom half drops open.
 * Each moving panel shows the plain back of the sheet until it passes 90°, with a shadow on the fold.
 *
 * `renderPaper` draws the whole sheet; it is drawn once per quarter and clipped, so it must render
 * the same at the same width every time. Until the sheet is measured (and after it opens) it is drawn once, normally.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

type Props = {
  play: boolean;
  width: number;
  /** The colour of the back of the sheet (what shows while folded). */
  backColor: string;
  renderPaper: () => React.ReactNode;
  onDone?: () => void;
};

const PERSPECTIVE = 1400;

export default function ChithiUnfold({ play, width, backColor, renderPaper, onDone }: Props) {
  const [height, setHeight] = useState(0);
  const [done, setDone] = useState(!play);

  const ry = useSharedValue(-180); // right column: -180 folded over the left, 0 open
  const rx = useSharedValue(180); // bottom row: 180 folded up over the top, 0 open
  const settle = useSharedValue(0); // the packet drops in

  useEffect(() => {
    if (!play || !height || done) return;
    const ease = Easing.bezier(0.33, 0, 0.2, 1);
    settle.value = withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) });
    ry.value = withDelay(420, withTiming(0, { duration: 620, easing: ease }));
    rx.value = withDelay(
      1120,
      withTiming(0, { duration: 680, easing: ease }, (fin) => {
        if (fin) runOnJS(setDone)(true);
      }),
    );
  }, [play, height, done, rx, ry, settle]);

  useEffect(() => {
    if (done) onDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const W = width;
  const H = height;
  const hw = W / 2;
  const hh = H / 2;

  // The packet (a quarter of the sheet) sits in the middle, then slides to where the open sheet lies.
  const sheetStyle = useAnimatedStyle(() => {
    const openR = interpolate(ry.value, [-180, 0], [0, 1]);
    const openB = interpolate(rx.value, [180, 0], [0, 1]);
    return {
      opacity: settle.value,
      transform: [
        { translateX: (1 - openR) * (hw / 2) },
        { translateY: (1 - openB) * (hh / 2) + (1 - settle.value) * 40 },
        { scale: 0.94 + settle.value * 0.06 },
      ],
    };
  });
  const rightColStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: PERSPECTIVE }, { rotateY: `${ry.value}deg` }],
  }));
  const bottomStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: PERSPECTIVE }, { rotateX: `${rx.value}deg` }],
  }));

  if (done || !play) return <View>{renderPaper()}</View>;

  // Measure once, invisibly, at the real width.
  if (!H) {
    return (
      <View style={{ opacity: 0 }} onLayout={(e: LayoutChangeEvent) => setHeight(Math.ceil(e.nativeEvent.layout.height))}>
        {renderPaper()}
      </View>
    );
  }

  /** One quarter of the sheet: the paper clipped to (col,row), with its plain back for when it faces away. */
  const Quarter = ({ col, row, angle, axis }: { col: 0 | 1; row: 0 | 1; angle?: SharedValue<number>; axis?: 'x' | 'y' }) => {
    const faceStyle = useAnimatedStyle(() => ({ opacity: angle ? (Math.abs(angle.value) > 90 ? 0 : 1) : 1 }));
    const backStyle = useAnimatedStyle(() => ({ opacity: angle ? (Math.abs(angle.value) > 90 ? 1 : 0) : 0 }));
    // Light falls off as the panel tips away from the reader.
    const shadeStyle = useAnimatedStyle(() => {
      if (!angle) return { opacity: 0 };
      const a = Math.abs(angle.value);
      const tilt = a > 90 ? 180 - a : a;
      return { opacity: (tilt / 90) * (axis === 'y' ? 0.28 : 0.34) };
    });
    return (
      <View style={{ width: hw, height: hh, overflow: 'hidden' }}>
        <Animated.View style={[StyleSheet.absoluteFill, faceStyle]}>
          <View style={{ position: 'absolute', left: -col * hw, top: -row * hh, width: W }}>{renderPaper()}</View>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: backColor }, backStyle]}>
          <View style={[StyleSheet.absoluteFill, styles.backGrain]} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, shadeStyle]} />
      </View>
    );
  };

  return (
    <View style={{ width: W, height: H }}>
      <Animated.View style={[{ width: W, height: H }, sheetStyle]}>
        {/* Left column: the top-left quarter stays; the bottom-left drops open. */}
        <View style={{ position: 'absolute', left: 0, top: 0, width: hw, height: H }}>
          <Quarter col={0} row={0} />
          <Animated.View style={[{ position: 'absolute', left: 0, top: hh, width: hw, height: hh, transformOrigin: 'top' }, bottomStyle]}>
            <Quarter col={0} row={1} angle={rx} axis="x" />
          </Animated.View>
        </View>
        {/* Right column: swings open first (carrying its folded bottom), then its bottom drops with the left. */}
        <Animated.View style={[{ position: 'absolute', left: hw, top: 0, width: hw, height: H, transformOrigin: 'left' }, rightColStyle]}>
          <Quarter col={1} row={0} angle={ry} axis="y" />
          <Animated.View style={[{ position: 'absolute', left: 0, top: hh, width: hw, height: hh, transformOrigin: 'top' }, bottomStyle]}>
            <Quarter col={1} row={1} angle={rx} axis="x" />
          </Animated.View>
        </Animated.View>
        {/* The crease lines, fading as the sheet flattens. */}
        <Crease ry={ry} rx={rx} W={W} H={H} />
      </Animated.View>
    </View>
  );
}

function Crease({ ry, rx, W, H }: { ry: SharedValue<number>; rx: SharedValue<number>; W: number; H: number }) {
  const v = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(ry.value), [0, 40], [0, 0.5]) * (Math.abs(rx.value) < 90 ? 1 : 0) }));
  const h = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(rx.value), [0, 40], [0, 0.5]) }));
  return (
    <>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: W / 2 - 0.5, top: 0, width: 1, height: H, backgroundColor: 'rgba(80,60,40,0.35)' }, v]} />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: H / 2 - 0.5, left: 0, height: 1, width: W, backgroundColor: 'rgba(80,60,40,0.35)' }, h]} />
    </>
  );
}

const styles = StyleSheet.create({
  backGrain: { backgroundColor: 'rgba(120,100,70,0.06)' },
});

/**
 * A letter that arrives folded in four and is opened by hand:
 *  - the folded packet lands slightly askew and tilted, showing its layered edges;
 *  - the right half is lifted (slow), passes upright, falls open (faster), lands with a small bounce;
 *  - then the bottom half the same way;
 *  - a lifted flap casts a shadow on the paper beside its crease, its own face darkens as it tips away,
 *    and its back shows the ink through the paper, reversed;
 *  - the sheet straightens and lies flat as it opens;
 *  - the finished letter cross-fades in over the four quarters, so nothing snaps; the two fold lines stay
 *    pressed into it, as they do on real paper;
 *  - the paper is heard as each half opens.
 *
 * `renderPaper` draws the whole sheet; it is drawn per quarter and clipped, so it must render the same
 * at the same width every time. Before it is measured (and once open) it is drawn once, normally.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import ChithiSound from './ChithiSound';

type Props = {
  play: boolean;
  width: number;
  /** The colour of the back of the sheet (what shows while folded). */
  backColor: string;
  renderPaper: () => React.ReactNode;
  onDone?: () => void;
  /** The sheet's height if already measured: the packet shows at once. */
  initialHeight?: number;
  /** Shrinks a long letter so it unfolds fully on screen, then grows to full size. 1 = no shrinking. */
  fit?: number;
  /** A torn or burnt sheet, whose visible edge lies well inside its box: fold lines stop further in. */
  tornEdge?: boolean;
};

const PERSPECTIVE = 1100;
// Shadow falling into the crease, then light catching the other side of the ridge.
const FOLD_COLORS = ['rgba(90,70,45,0)', 'rgba(90,70,45,0.07)', 'rgba(90,70,45,0.18)', 'rgba(255,255,255,0.32)', 'rgba(255,255,255,0)'];
const FOLD_STOPS = [0, 0.38, 0.5, 0.6, 1];

/** Lift slowly to upright, fall open faster, land and bounce once. */
function openHinge(from: number, bounce: number) {
  'worklet';
  const mid = from / 2;
  return withSequence(
    withTiming(mid, { duration: 190, easing: Easing.out(Easing.quad) }),
    withTiming(0, { duration: 140, easing: Easing.in(Easing.quad) }),
    withTiming(bounce, { duration: 50, easing: Easing.out(Easing.quad) }),
    withTiming(0, { duration: 90, easing: Easing.inOut(Easing.quad) }),
  );
}

export default function ChithiUnfold({ play, width, backColor, renderPaper, onDone, initialHeight = 0, fit = 1, tornEdge = false }: Props) {
  const [height, setHeight] = useState(initialHeight);
  // Already measured: the envelope put the packet right here, so no drop or fade-in.
  const handed = initialHeight > 0;
  const [done, setDone] = useState(!play);
  // Kept after the animation ends, so the last of the sound is not cut off.
  const [sounded, setSounded] = useState(play);
  useEffect(() => {
    if (play) setSounded(true);
  }, [play]);

  const ry = useSharedValue(-180); // right column: -180 folded over the left, 0 open
  const rx = useSharedValue(180); // bottom row: 180 folded up over the top, 0 open
  const settle = useSharedValue(initialHeight > 0 ? 1 : 0); // the packet lands
  const grow = useSharedValue(0); // fitted size -> full size, once open
  const flat = useSharedValue(0); // 0 held (tilted, askew) .. 1 lying flat
  const reveal = useSharedValue(play ? 0 : 1); // the finished letter fading in over the quarters

  useEffect(() => {
    if (!play || !height || done) return;
    // About 0.75 s in all (about 1 s for a long letter that then grows).
    settle.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });
    flat.value = withDelay(80, withTiming(1, { duration: 640, easing: Easing.inOut(Easing.cubic) }));
    ry.value = withDelay(60, openHinge(-180, -6));
    // The last flap lands without a bounce: a bounce showed the fold and its shading once more.
    rx.value = withDelay(400, openHinge(180, 0));
    // As it lands, the finished letter fades in over the quarters (same place, same size) ...
    reveal.value = withDelay(660, withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) }));
    // ... and only then does a shrunken long letter grow to full size.
    grow.value = withDelay(
      780,
      withTiming(1, { duration: fit < 1 ? 260 : 40, easing: Easing.inOut(Easing.cubic) }, (fin) => {
        if (fin) runOnJS(setDone)(true);
      }),
    );
    // Never leave a letter folded: if an animation is interrupted, finish anyway.
    const safety = setTimeout(() => setDone(true), 2200);
    return () => clearTimeout(safety);
  }, [play, height, done, rx, ry, settle, flat, grow, fit, reveal]);

  useEffect(() => {
    if (done) onDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const W = width;
  const H = height;
  const hw = W / 2;
  const hh = H / 2;
  // Fold lines stay on the paper: short of its edges, and below the strip of tape at the top.
  const side = tornEdge ? Math.round(W * 0.075) : 6;
  const edge = { side, top: Math.max(side, 18), bottom: side };

  // The packet (a quarter) lands in the middle, a little askew and tipped back; it straightens and slides
  // to where the open sheet lies as each half opens.
  const sheetStyle = useAnimatedStyle(() => {
    const openR = interpolate(ry.value, [-180, 0], [0, 1], 'clamp');
    const openB = interpolate(rx.value, [180, 0], [0, 1], 'clamp');
    return {
      opacity: settle.value,
      transform: [
        { perspective: PERSPECTIVE },
        { translateX: (1 - openR) * (hw / 2) },
        { translateY: (1 - openB) * (hh / 2) + (1 - settle.value) * 50 },
        { rotateX: `${(1 - flat.value) * 14}deg` },
        { rotateZ: `${(1 - flat.value) * -4}deg` },
        { scale: handed ? 1 : 0.92 + settle.value * 0.04 + flat.value * 0.04 },
      ],
    };
  });
  const rightColStyle = useAnimatedStyle(() => ({ transform: [{ perspective: PERSPECTIVE }, { rotateY: `${ry.value}deg` }] }));
  const bottomStyle = useAnimatedStyle(() => ({ transform: [{ perspective: PERSPECTIVE }, { rotateX: `${rx.value}deg` }] }));

  const fitStyle = useAnimatedStyle(() => ({ transform: [{ scale: fit + (1 - fit) * grow.value }] }));
  const open = done || !play;
  const finalStyle = useAnimatedStyle(() => ({ opacity: reveal.value, transform: [{ scale: fit + (1 - fit) * grow.value }] }));

  const q = { hw, hh, W, backColor, renderPaper };
  return (
    <View>
      {/* The finished letter is always mounted underneath (so its paper image never reloads), and measures the sheet. */}
      <Animated.View
        style={[styles.final, open ? styles.shown : finalStyle]}
        onLayout={(e: LayoutChangeEvent) => setHeight(Math.ceil(e.nativeEvent.layout.height))}>
        {renderPaper()}
        <FoldMarks edge={edge} />
      </Animated.View>
      {sounded ? <ChithiSound name="unfold" play={H > 0} /> : null}
      {!open && H > 0 ? (
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: 'top' }, fitStyle]}>
      <Animated.View style={[{ width: W, height: H }, sheetStyle]}>
        {/* Left column: the top-left quarter stays; the bottom-left drops open. */}
        <View style={{ position: 'absolute', left: 0, top: 0, width: hw, height: H }}>
          <Quarter {...q} col={0} row={0} />
          {/* Shadows of the flaps while they are lifted over / beside this quarter. */}
          <CastShadow angle={ry} side="right" w={hw} h={hh} />
          <CastShadow angle={rx} side="bottom" w={hw} h={hh} />
          <Animated.View style={[{ position: 'absolute', left: 0, top: hh, width: hw, height: hh, transformOrigin: 'top' }, bottomStyle]}>
            <Quarter {...q} col={0} row={1} angle={rx} axis="x" />
          </Animated.View>
        </View>
        {/* Right column: swings open first (carrying its folded bottom), then its bottom drops with the left. */}
        <Animated.View style={[{ position: 'absolute', left: hw, top: 0, width: hw, height: H, transformOrigin: 'left' }, rightColStyle]}>
          <Quarter {...q} col={1} row={0} angle={ry} axis="y" />
          <CastShadow angle={rx} side="bottom" w={hw} h={hh} />
          <Animated.View style={[{ position: 'absolute', left: 0, top: hh, width: hw, height: hh, transformOrigin: 'top' }, bottomStyle]}>
            <Quarter {...q} col={1} row={1} angle={rx} axis="x" />
          </Animated.View>
        </Animated.View>
        <Creases ry={ry} rx={rx} W={W} H={H} edge={edge} />
        <LayeredEdges ry={ry} rx={rx} hw={hw} hh={hh} />
      </Animated.View>
      </Animated.View>
      ) : null}
    </View>
  );
}

type QProps = {
  col: 0 | 1;
  row: 0 | 1;
  angle?: SharedValue<number>;
  axis?: 'x' | 'y';
  hw: number;
  hh: number;
  W: number;
  backColor: string;
  renderPaper: () => React.ReactNode;
};

/** One quarter of the sheet: the writing, or (once turned past upright) the back with the ink showing through. */
function Quarter({ col, row, angle, axis, hw, hh, W, backColor, renderPaper }: QProps) {
  const faceStyle = useAnimatedStyle(() => ({ opacity: angle && Math.abs(angle.value) > 90 ? 0 : 1 }));
  const backStyle = useAnimatedStyle(() => ({ opacity: angle && Math.abs(angle.value) > 90 ? 1 : 0 }));
  // Tipping away from the light: darker the more it leans, darkest along the hinge.
  const lightStyle = useAnimatedStyle(() => {
    if (!angle) return { opacity: 0 };
    const a = Math.abs(angle.value);
    const tilt = a > 90 ? 180 - a : a;
    return { opacity: Math.min(1, tilt / 80) * 0.55 };
  });
  // The paper is drawn once and then only moved (a texture), instead of being redrawn on every frame.
  const paper = (
    <View renderToHardwareTextureAndroid shouldRasterizeIOS style={{ position: 'absolute', left: -col * hw, top: -row * hh, width: W }}>
      {renderPaper()}
    </View>
  );
  const hinge = axis === 'y' ? { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } } : { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } };
  return (
    <View style={{ width: hw, height: hh, overflow: 'hidden' }}>
      <Animated.View style={[StyleSheet.absoluteFill, faceStyle]}>{paper}</Animated.View>
      {angle ? (
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: backColor }, backStyle]}>
          {/* A faint tint stands for the ink seen through the paper (the paper itself is not drawn twice). */}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(110,90,60,0.08)' }]} />
        </Animated.View>
      ) : null}
      {angle ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, lightStyle]}>
          <LinearGradient {...hinge} colors={['rgba(40,28,15,0.55)', 'rgba(40,28,15,0.12)']} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The shadow a lifted flap throws on the paper next to its crease: strongest when it stands upright. */
function CastShadow({ angle, side, w, h }: { angle: SharedValue<number>; side: 'right' | 'bottom'; w: number; h: number }) {
  const style = useAnimatedStyle(() => {
    const a = Math.min(Math.abs(angle.value), 180);
    return { opacity: Math.sin((a * Math.PI) / 180) * 0.5 };
  });
  const g =
    side === 'right'
      ? { start: { x: 1, y: 0.5 }, end: { x: 0, y: 0.5 }, box: { right: 0, top: 0, width: w * 0.55, height: h } }
      : { start: { x: 0.5, y: 1 }, end: { x: 0.5, y: 0 }, box: { left: 0, top: h * 0.45, width: w, height: h * 0.55 } };
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', ...g.box }, style]}>
      <LinearGradient start={g.start} end={g.end} colors={['rgba(30,20,10,0.45)', 'rgba(30,20,10,0)']} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

type Edge = { side: number; top: number; bottom: number };
// A fold is faintest where it meets the edge of the sheet.
const FOLD_ENDS = [0.08, 0.18, 0.3, 0.44, 0.58, 0.72, 0.84, 0.94].map((o) => ({ o, size: 5 }));
const FOLD_RUN = [...FOLD_ENDS, { o: 1, size: 0 }, ...[...FOLD_ENDS].reverse()];

/** What the folding leaves behind: a soft ridge down the middle and across it, dividing the sheet in four. */
function FoldMarks({ edge }: { edge: Edge }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[styles.foldDown, { top: edge.top, bottom: edge.bottom }]}>
        {FOLD_RUN.map((r, i) => (
          <LinearGradient key={i} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} colors={FOLD_COLORS} locations={FOLD_STOPS} style={[{ opacity: r.o }, r.size ? { height: r.size } : styles.fill]} />
        ))}
      </View>
      <View style={[styles.foldAcross, { left: edge.side, right: edge.side }]}>
        {FOLD_RUN.map((r, i) => (
          <LinearGradient key={i} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} colors={FOLD_COLORS} locations={FOLD_STOPS} style={[{ opacity: r.o }, r.size ? { width: r.size } : styles.fill]} />
        ))}
      </View>
    </View>
  );
}

/** Lines seen while a flap is lifted. */
function Creases({ ry, rx, W, H, edge }: { ry: SharedValue<number>; rx: SharedValue<number>; W: number; H: number; edge: Edge }) {
  const v = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(ry.value), [0, 50], [0, 0.55], 'clamp') * (Math.abs(rx.value) < 90 ? 1 : 0) }));
  // Across the right half only once it has swung open (drawn full width earlier, it stuck out beside the folded packet),
  // and not at all while the bottom half is still folded up.
  const h = useAnimatedStyle(() => ({
    opacity: Math.abs(rx.value) > 150 ? 0 : interpolate(Math.abs(rx.value), [0, 50], [0, 0.55], 'clamp'),
    width: Math.abs(ry.value) < 90 ? W - 2 * edge.side : W / 2 - edge.side,
  }));
  return (
    <>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: W / 2 - 1, top: edge.top, width: 2, height: H - edge.top - edge.bottom }, v]}>
        <LinearGradient start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} colors={['rgba(255,255,255,0.6)', 'rgba(90,70,45,0.45)']} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: H / 2 - 1, left: edge.side, height: 2 }, h]}>
        <LinearGradient start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} colors={['rgba(255,255,255,0.6)', 'rgba(90,70,45,0.45)']} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </>
  );
}

/** While folded, the packet's folded edges show the layers of paper inside it. */
function LayeredEdges({ ry, rx, hw, hh }: { ry: SharedValue<number>; rx: SharedValue<number>; hw: number; hh: number }) {
  const right = useAnimatedStyle(() => ({ opacity: Math.abs(ry.value) > 150 ? 1 : 0 }));
  const bottom = useAnimatedStyle(() => ({ opacity: Math.abs(rx.value) > 150 ? 1 : 0 }));
  return (
    <>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: hw - 3, top: 2, width: 3, height: hh - 2 }, right]}>
        <View style={[styles.layer, { left: 0 }]} />
        <View style={[styles.layer, { left: 1.5 }]} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: hh - 3, left: 2, height: 3, width: hw - 2 }, bottom]}>
        <View style={[styles.layerH, { top: 0 }]} />
        <View style={[styles.layerH, { top: 1.5 }]} />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  final: { zIndex: 2, transformOrigin: 'top' },
  shown: { opacity: 1, transform: [{ scale: 1 }] },
  foldDown: { position: 'absolute', left: '50%', marginLeft: -4, width: 8 },
  foldAcross: { position: 'absolute', top: '50%', marginTop: -4, height: 8, flexDirection: 'row' },
  fill: { flex: 1 },
  layer: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(90,70,45,0.35)' },
  layerH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(90,70,45,0.35)' },
});

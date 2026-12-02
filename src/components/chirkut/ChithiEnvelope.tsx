/**
 * A চিঠি arriving in its cover, opened like a real letter:
 *   seal pops → flap folds open (3D, the lining shows) → the letter slides out → onOpened().
 * The cover is the sender's chosen envelope image; without one, plain kraft.
 */
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, Image as SvgImage, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

type Props = {
  width: number;
  /** The cover (envelope) image; null = plain kraft. */
  coverUrl: string | null;
  /** The letter peeking out while it slides. */
  paperUrl: string | null;
  paperColor: string;
  /** Starts opening by itself after a moment (otherwise on tap). */
  autoOpen?: boolean;
  onOpened: () => void;
  label?: string;
  /** Where the folded letter should end up (window coordinates), so the unfolding starts exactly there. */
  getTarget?: (cb: (t: { cx: number; cy: number; w: number; h: number } | null) => void) => void;
};

const KRAFT = '#C9A577';

export default function ChithiEnvelope({ width, coverUrl, paperUrl, paperColor, autoOpen = true, onOpened, label, getTarget }: Props) {
  const W = width;
  const H = Math.round(width * 0.64);
  const flapH = Math.round(H * 0.58);

  const seal = useSharedValue(1); // 1 = whole, 0 = popped
  const flapClose = useSharedValue(0); // 0..90 deg (front face folding back)
  const flapOpen = useSharedValue(90); // 90..0 deg (lining unfolding upward)
  const letter = useSharedValue(0); // 0 = inside, 1 = out
  const started = useSharedValue(0);
  const glide = useSharedValue(0); // 0 = above the envelope, 1 = at the unfolding spot
  const gone = useSharedValue(0); // the envelope drops away
  const toX = useSharedValue(0);
  const toY = useSharedValue(0);
  const toSX = useSharedValue(1);
  const toSY = useSharedValue(1);
  const rootRef = useRef<View>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
  const PW = Math.round(W * 0.46);
  const PH = Math.round(PW * 1.3);

  const handOver = () => {
    if (!getTarget || !rootRef.current) return void onOpened();
    getTarget((t) => {
      if (!t) return void onOpened();
      rootRef.current?.measureInWindow((x, y) => {
        // The packet's centre as it sits now, risen out of the envelope.
        toX.value = t.cx - (x + W / 2);
        toY.value = t.cy - (y + flapH + H * 0.04 + PH / 2 - PH * 0.95);
        toSX.value = t.w / PW;
        toSY.value = t.h / PH;
        gone.value = withTiming(1, { duration: 240, easing: Easing.in(Easing.quad) });
        glide.value = withTiming(1, { duration: 520, easing: Easing.inOut(Easing.cubic) });
        later(onOpened, 540);
      });
    });
  };

  const open = () => {
    if (started.value) return;
    started.value = 1;
    const ease = Easing.bezier(0.22, 0.61, 0.36, 1);
    seal.value = withTiming(0, { duration: 220 });
    flapClose.value = withDelay(160, withTiming(90, { duration: 300, easing: Easing.in(Easing.quad) }));
    flapOpen.value = withDelay(460, withTiming(0, { duration: 340, easing: Easing.out(Easing.quad) }));
    letter.value = withDelay(760, withTiming(1, { duration: 620, easing: ease }));
    // Hand over on the JS side (a worklet callback can be dropped on remount).
    later(handOver, 760 + 620 + 60);
  };

  useEffect(() => {
    if (!autoOpen) return;
    const t = setTimeout(open, 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen]);

  const sealStyle = useAnimatedStyle(() => ({ opacity: seal.value, transform: [{ scale: 0.6 + seal.value * 0.4 }] }));
  const closedFlapStyle = useAnimatedStyle(() => ({
    opacity: flapClose.value < 89 ? 1 : 0,
    transform: [{ perspective: 800 }, { rotateX: `${flapClose.value}deg` }],
  }));
  const openFlapStyle = useAnimatedStyle(() => ({
    opacity: flapOpen.value < 89 ? 1 : 0,
    transform: [{ perspective: 800 }, { rotateX: `${flapOpen.value}deg` }],
  }));
  // The letter comes out folded (as it was put in): it rises clear of the pocket, tilting a little in the hand.
  const letterStyle = useAnimatedStyle(() => {
    const g = glide.value;
    const s = 1 + letter.value * 0.06;
    return {
      transform: [
        { translateX: g * toX.value },
        { translateY: -letter.value * (PH * 0.95) + g * toY.value },
        { perspective: 1100 },
        { rotateX: `${g * 14}deg` },
        { rotateZ: `${letter.value * -3 - g}deg` },
        { scaleX: s + (toSX.value - s) * g },
        { scaleY: s + (toSY.value - s) * g },
      ],
    };
  });
  const goneStyle = useAnimatedStyle(() => ({ opacity: 1 - gone.value, transform: [{ translateY: gone.value * 60 }] }));

  const pocket = `0,0 ${W / 2},${flapH * 0.92} ${W},0 ${W},${H} 0,${H}`;

  return (
    <View ref={rootRef} collapsable={false}>
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Open the letter" style={{ width: W, height: H + flapH, alignItems: 'center' }}>
      <View style={{ width: W, height: H, marginTop: flapH }}>
        {/* Back of the envelope (inside), darker */}
        <Animated.View style={[StyleSheet.absoluteFill, goneStyle]}>
        <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
          <Defs>
            <ClipPath id="back">
              <Rect x={0} y={0} width={W} height={H} rx={6} />
            </ClipPath>
          </Defs>
          {coverUrl ? <SvgImage href={{ uri: coverUrl }} width={W} height={H} preserveAspectRatio="xMidYMid slice" clipPath="url(#back)" /> : <Rect width={W} height={H} rx={6} fill={KRAFT} />}
          <Rect width={W} height={H} rx={6} fill="rgba(0,0,0,0.28)" />
        </Svg>

        {/* Flap opened upward: its inside (lining) */}
        <Animated.View style={[{ position: 'absolute', left: 0, top: -flapH, width: W, height: flapH, transformOrigin: 'bottom' }, openFlapStyle]}>
          <Svg width={W} height={flapH}>
            <Defs>
              <ClipPath id="lining">
                <Polygon points={`0,${flapH} ${W / 2},0 ${W},${flapH}`} />
              </ClipPath>
            </Defs>
            {coverUrl ? <SvgImage href={{ uri: coverUrl }} width={W} height={flapH} preserveAspectRatio="xMidYMid slice" clipPath="url(#lining)" /> : null}
            <Polygon points={`0,${flapH} ${W / 2},0 ${W},${flapH}`} fill={coverUrl ? 'rgba(255,248,235,0.55)' : '#B8946A'} />
          </Svg>
        </Animated.View>

        </Animated.View>

        {/* The letter, folded in four, sliding out */}
        <Animated.View style={[styles.letter, { left: (W - PW) / 2, width: PW, height: PH, top: H * 0.04, backgroundColor: paperColor }, letterStyle]}>
          {paperUrl ? (
            <Svg width={PW} height={PH}>
              <SvgImage href={{ uri: paperUrl }} width={PW * 2} height={PH * 2} preserveAspectRatio="xMidYMid slice" />
            </Svg>
          ) : null}
          {/* the back of a folded sheet: soft light, the layers along the folded edges */}
          <Svg width={PW} height={PH} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="pk" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#fff" stopOpacity="0.25" />
                <Stop offset="1" stopColor="#5a4630" stopOpacity="0.12" />
              </LinearGradient>
            </Defs>
            <Rect width={PW} height={PH} fill="url(#pk)" />
            <Rect x={PW - 3} y={2} width={1} height={PH - 2} fill="rgba(90,70,45,0.35)" />
            <Rect x={PW - 1.5} y={3} width={1} height={PH - 3} fill="rgba(90,70,45,0.25)" />
            <Rect x={2} y={PH - 3} width={PW - 2} height={1} fill="rgba(90,70,45,0.35)" />
            <Rect x={3} y={PH - 1.5} width={PW - 3} height={1} fill="rgba(90,70,45,0.25)" />
          </Svg>
        </Animated.View>

        {/* Front pocket (over the letter), then the closed flap */}
        <Animated.View style={[StyleSheet.absoluteFill, goneStyle]} pointerEvents="none">
        <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <ClipPath id="pocket">
              <Polygon points={pocket} />
            </ClipPath>
            <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000" stopOpacity="0.10" />
              <Stop offset="0.5" stopColor="#000" stopOpacity="0" />
              <Stop offset="1" stopColor="#000" stopOpacity="0.12" />
            </LinearGradient>
          </Defs>
          {coverUrl ? <SvgImage href={{ uri: coverUrl }} width={W} height={H} preserveAspectRatio="xMidYMid slice" clipPath="url(#pocket)" /> : <Polygon points={pocket} fill={KRAFT} />}
          <Polygon points={pocket} fill="url(#shade)" />
          {/* folded side seams */}
          <Polygon points={`0,${H} ${W / 2},${H * 0.52} ${W},${H}`} fill="rgba(0,0,0,0.06)" />
        </Svg>

        {/* Flap, closed: folds back first */}
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: W, height: flapH, transformOrigin: 'top' }, closedFlapStyle]}>
          <Svg width={W} height={flapH}>
            <Defs>
              <ClipPath id="flap">
                <Polygon points={`0,0 ${W / 2},${flapH} ${W},0`} />
              </ClipPath>
            </Defs>
            {coverUrl ? <SvgImage href={{ uri: coverUrl }} width={W} height={flapH} preserveAspectRatio="xMidYMid slice" clipPath="url(#flap)" /> : <Polygon points={`0,0 ${W / 2},${flapH} ${W},0`} fill="#D4B285" />}
            <Polygon points={`0,0 ${W / 2},${flapH} ${W},0`} fill="rgba(0,0,0,0.08)" />
          </Svg>
          {/* wax seal at the tip */}
          <Animated.View style={[styles.seal, { left: W / 2 - 22, top: flapH - 30 }, sealStyle]}>
            <Text style={styles.sealHeart}>♥</Text>
          </Animated.View>
        </Animated.View>
        </Animated.View>
      </View>
      {label ? <Animated.Text style={[styles.label, goneStyle]}>{label}</Animated.Text> : null}
    </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  letter: {
    position: 'absolute',
    borderRadius: 3,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  seal: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#B3263E',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#8E1A2E',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
  },
  sealHeart: { color: '#F6C7CF', fontSize: 20, marginTop: -1 },
  label: { marginTop: 18, fontSize: 14, color: '#8A7A66', fontWeight: '600' },
});

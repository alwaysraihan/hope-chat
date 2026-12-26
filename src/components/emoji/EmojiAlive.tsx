import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import EmojiGlyph from './EmojiGlyph';
import { ROUND, motionOf, type Motion } from './motions';
import { haptic } from '../../ui/haptics';

/** One moment (0 to 1) of a movement. Every movement begins and ends at rest, so rounds join and stops are clean. */
export function pose(kind: Motion, t: number, size: number) {
  'worklet';
  const wave = Math.sin(t * Math.PI * 2);
  const hump = Math.sin(t * Math.PI);
  let x = 0, y = 0, turn = 0, sx = 1, sy = 1;
  if (kind === 'laugh') { turn = wave * 9; y = -hump * size * 0.07; sy = 1 + Math.sin(t * Math.PI * 4) * 0.04; }
  else if (kind === 'sob') { x = Math.sin(t * Math.PI * 4) * size * 0.022; y = hump * size * 0.02; }
  else if (kind === 'beat') { const b = t < 0.6 ? Math.abs(Math.sin((t / 0.6) * Math.PI * 2)) : 0; sx = sy = 1 + b * (t < 0.3 ? 0.17 : 0.1); }
  else if (kind === 'wave') { turn = Math.sin(t * Math.PI * 4) * 15; }
  else if (kind === 'spin') { turn = t * 360; sx = sy = 1 + hump * 0.06; }
  else if (kind === 'flicker') { sy = 1 + wave * 0.08; sx = 1 - wave * 0.05; turn = Math.sin(t * Math.PI * 4) * 2.5; }
  else if (kind === 'breathe') { sx = sy = 1 + hump * 0.07; y = hump * size * 0.015; }
  else if (kind === 'float') { y = -hump * size * 0.12; turn = wave * 5; }
  else if (kind === 'shake') { x = Math.sin(t * Math.PI * 6) * size * 0.045 * hump; turn = Math.sin(t * Math.PI * 6) * 6 * hump; }
  else if (kind === 'pop') { sx = sy = 1 + hump * 0.2; turn = wave * 11; y = -hump * size * 0.07; }
  else if (kind === 'drive') { x = wave * size * 0.12; y = -Math.abs(Math.sin(t * Math.PI * 6)) * size * 0.025; turn = -wave * 3; }
  else if (kind === 'nod') { turn = -hump * 13; y = -hump * size * 0.09; }
  else { turn = wave * 9; }
  return { transform: [{ translateX: x }, { translateY: y }, { rotate: `${turn}deg` }, { scaleX: sx }, { scaleY: sy }] };
}

/** Plays a movement a number of times each time `run` changes; `Infinity` keeps going. */
export function useMotion(kind: Motion, size: number, run: number, rounds: number, delay = 0) {
  const still = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (still || !run) { p.value = 0; return; }
    p.value = 0;
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: ROUND[kind], easing: Easing.linear }), Number.isFinite(rounds) ? rounds : -1));
    return () => cancelAnimation(p);
  }, [run, still, kind, rounds, delay, p]);
  return useAnimatedStyle(() => pose(kind, p.value, size), [kind, size]);
}

const SPARKS = [-62, -34, -8, 20, 46, 70];
function Spark({ emoji, size, turn, far }: { emoji: string; size: number; turn: number; far: number }) {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }); }, [p]);
  const s = useAnimatedStyle(() => {
    const a = (turn * Math.PI) / 180;
    return { opacity: 1 - p.value ** 3, transform: [{ translateX: Math.sin(a) * far * p.value }, { translateY: -Math.cos(a) * far * p.value + 26 * p.value ** 2 }, { scale: 0.4 + p.value * 0.6 }, { rotate: `${turn * p.value}deg` }] };
  });
  return <Animated.View style={[{ position: 'absolute' }, s]}><EmojiGlyph emoji={emoji} size={size} /></Animated.View>;
}

type Props = { emoji: string; size: number; /** Moves when it appears. */ play?: boolean; delay?: number };

/** A large emoji in a chat. It moves as it arrives, and a tap plays it again and throws a few small ones. */
function EmojiAlive({ emoji, size, play = true, delay = 0 }: Props) {
  const still = useReducedMotion();
  const kind = motionOf(emoji);
  const [run, setRun] = useState(play ? 1 : 0);
  const [burst, setBurst] = useState(0);
  const style = useMotion(kind, size, run, Math.max(1, Math.round(2600 / ROUND[kind])), run === 1 ? 250 + delay : 0);
  const down = useRef({ x: 0, y: 0, at: 0 });
  // Raw touches: the bubble around it keeps its own long press.
  const start = useCallback((e: GestureResponderEvent) => { down.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now() }; }, []);
  const end = useCallback((e: GestureResponderEvent) => {
    const d = down.current;
    if (still || Date.now() - d.at > 280 || Math.hypot(e.nativeEvent.pageX - d.x, e.nativeEvent.pageY - d.y) > 10) return;
    haptic('light');
    setRun(n => n + 1);
    setBurst(n => n + 1);
  }, [still]);
  useEffect(() => {
    if (!burst) return;
    const id = setTimeout(() => setBurst(0), 950);
    return () => clearTimeout(id);
  }, [burst]);
  return (
    <View onTouchStart={start} onTouchEnd={end} style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={style}><EmojiGlyph emoji={emoji} size={size} /></Animated.View>
      {burst ? SPARKS.map((t, i) => <Spark key={`${burst}-${i}`} emoji={emoji} size={size * (0.26 + (i % 3) * 0.05)} turn={t} far={size * (1 + (i % 2) * 0.3)} />) : null}
    </View>
  );
}
export default React.memo(EmojiAlive);

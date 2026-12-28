import { useEffect } from 'react';
import { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { ROUND, type Motion } from './motions';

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

import React, { useEffect, useMemo, useState } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useColors } from '../../hooks/useColors';
import { EFFECTS, type EffectKey, type ScreenEffect } from '../../services/v2/expression';

export type PlayableEffect = ScreenEffect | EffectKey;

const CONFETTI = ['#FF4E8C', '#FFC83D', '#1FB37A', '#0A84FF', '#7C5CFF'];
const LABEL: Record<string, { glyph: string; name: string }> = {
  confetti: { glyph: '🎉', name: 'Confetti' },
  hearts: { glyph: '❤️', name: 'Hearts' },
  balloons: { glyph: '🎈', name: 'Happy birthday' },
  eid: { glyph: '🌙', name: 'Eid Mubarak' },
  petals: { glyph: '🌸', name: 'Petals' },
  slam: { glyph: '💥', name: 'Slam' },
  gentle: { glyph: '🌿', name: 'Gentle' },
  ink: { glyph: '🫥', name: 'Invisible ink' },
};

const CFG: Record<ScreenEffect, { n: number; rise: boolean; dur: number; glyphs?: string[]; size: number }> = {
  confetti: { n: 30, rise: false, dur: 2200, size: 10 },
  hearts: { n: 14, rise: true, dur: 2800, glyphs: ['❤️', '💗'], size: 24 },
  balloons: { n: 12, rise: true, dur: 3600, glyphs: ['🎈', '🎈', '🎀'], size: 34 },
  eid: { n: 10, rise: false, dur: 5000, glyphs: ['✨', '🌙', '✨', '✨'], size: 20 },
  petals: { n: 14, rise: false, dur: 4600, glyphs: ['🌸'], size: 22 },
};

function Particle({ i, effect, play, h, w }: { i: number; effect: ScreenEffect; play: number; h: number; w: number }) {
  const cfg = CFG[effect];
  const p = useSharedValue(0);
  const left = ((i * 37) % 94) / 100 * w;
  const drift = ((i * 13) % 40) - 20;
  useEffect(() => {
    p.value = 0;
    p.value = withDelay((i % 7) * 140, withTiming(1, { duration: cfg.dur, easing: effect === 'confetti' ? Easing.in(Easing.quad) : Easing.linear }));
  }, [play, i, p, cfg.dur, effect]);
  const st = useAnimatedStyle(() => ({
    opacity: p.value === 0 ? 0 : p.value > 0.85 ? (1 - p.value) / 0.15 : 1,
    transform: [
      { translateY: cfg.rise ? h * (1 - p.value) : -40 + (h + 40) * p.value },
      { translateX: drift * Math.sin(p.value * 6) },
      // Balloons and hearts sway upright; falling pieces tumble.
      { rotate: `${(cfg.rise ? 12 * Math.sin(p.value * 8) : p.value * 360) * (i % 2 ? 1 : -1)}deg` },
    ],
  }));
  const glyph = cfg.glyphs?.[i % cfg.glyphs.length];
  return (
    <Animated.View style={[{ position: 'absolute', left, top: 0 }, st]}>
      {glyph ? <Text style={{ fontSize: cfg.size + (i % 3) * 6 }} allowFontScaling={false}>{glyph}</Text> : <View style={{ width: cfg.size, height: cfg.size * 0.6, borderRadius: 2, backgroundColor: CONFETTI[i % CONFETTI.length] }} />}
    </Animated.View>
  );
}

type Props = {
  effect: PlayableEffect | null;
  /** Change this number to replay. */
  playKey?: number;
  /** Show the Reduce Motion version even when the phone setting is off (preview). */
  forceReduced?: boolean;
  onDone?: () => void;
};

/** Full-screen effect. Plays once over the thread without blocking touches. Reduce Motion shows a still glow and a label. */
export default function EffectPlayer({ effect, playKey = 0, forceReduced, onDone }: Props) {
  const c = useColors();
  const sys = useReducedMotion();
  const still = forceReduced || sys;
  const screen = effect && effect in CFG ? (effect as ScreenEffect) : null;
  const label = effect ? LABEL[effect] : null;
  const [done, setDone] = useState(false);
  const [box, setBox] = useState(Dimensions.get('window'));

  useEffect(() => {
    setDone(false);
    if (!effect) return;
    const t = setTimeout(() => { setDone(true); onDone?.(); }, still ? 2500 : (screen ? CFG[screen].dur + 1200 : 1000));
    return () => clearTimeout(t);
  }, [effect, playKey, still, screen, onDone]);

  const idx = useMemo(() => Array.from({ length: screen ? CFG[screen].n : 0 }, (_, i) => i), [screen]);
  if (!effect || !label) return null;
  if (still) {
    if (done && !forceReduced) return null;
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'flex-start', paddingTop: 24 }]} accessibilityLiveRegion="polite">
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 14, minHeight: 36, borderRadius: 18, backgroundColor: c.cardBg, borderWidth: 1, borderColor: c.primaryStrong }} accessible accessibilityLabel={`${label.name} effect`}>
          <Text style={{ fontSize: 16 }}>{label.glyph}</Text>
          <Text style={{ color: c.textPrimary, fontSize: 13.5, fontWeight: '600' }}>{`${label.name} effect`}</Text>
        </View>
      </View>
    );
  }
  if (!screen || done) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={e => setBox(e.nativeEvent.layout as never)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {idx.map(i => <Particle key={`${playKey}-${i}`} i={i} effect={screen} play={playKey} h={box.height} w={box.width} />)}
    </View>
  );
}

type BubbleProps = {
  effect: EffectKey | null;
  playKey?: number;
  forceReduced?: boolean;
  children: React.ReactNode;
  /** Invisible ink: the cover colour and what is revealed. */
  onReveal?: () => void;
};

/** Wraps a message bubble for slam, gentle and invisible ink. Other effects pass children through. */
export function EffectBubble({ effect, playKey = 0, forceReduced, children, onReveal }: BubbleProps) {
  const c = useColors();
  const sys = useReducedMotion();
  const still = forceReduced || sys;
  const s = useSharedValue(1);
  const o = useSharedValue(1);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setRevealed(false);
    if (still || !effect) { s.value = 1; o.value = 1; return; }
    if (effect === 'slam') { s.value = 1.9; s.value = withSequence(withTiming(1.9, { duration: 0 }), withSpring(1, { damping: 7, stiffness: 160 })); }
    if (effect === 'gentle') { s.value = 0.6; o.value = 0.3; s.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }); o.value = withTiming(1, { duration: 700 }); }
  }, [effect, playKey, still, s, o]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: o.value }));

  const label = effect ? LABEL[effect] : null;
  const glow = still && label && effect !== 'ink' ? { shadowColor: c.primaryStrong, shadowOpacity: 0.6, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 6 } : null;
  const hidden = effect === 'ink' && !revealed;
  return (
    <View style={{ alignSelf: 'flex-end', alignItems: 'flex-end' }}>
      <Animated.View style={[glow, st, { transformOrigin: 'right bottom' } as object]}>
        {children}
        {hidden ? (
          <Pressable
            onPress={() => { setRevealed(true); onReveal?.(); }}
            accessibilityRole="button"
            accessibilityLabel="Hidden message. Tap to reveal"
            style={{ ...(StyleSheet.absoluteFill as object), borderRadius: 18, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.hairline }}
          >
            <Text style={{ color: c.textPrimary, fontSize: 13.5, fontWeight: '600' }}>Tap to reveal</Text>
          </Pressable>
        ) : null}
      </Animated.View>
      {still && label ? <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 4 }}>{`${label.name}`}</Text> : null}
    </View>
  );
}

export { EFFECTS };

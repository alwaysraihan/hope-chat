import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useColors } from '../../hooks/useColors';
import { EFFECTS, WORD_PRESETS, type EffectKey, type ScreenEffect } from '../../services/v2/expression';
import EmojiGlyph from '../emoji/EmojiGlyph';
import { EFFECT_PICTURES, type EffectPicture } from './effectPictures';
import { lengthOf, piecesFor, rainOf, type Piece } from './effectMotion';

export type PlayableEffect = ScreenEffect | EffectKey;

const LABEL: Record<PlayableEffect, { icon: EffectPicture; name: string }> = {
  confetti: { icon: 'icon-congrats', name: 'Confetti' },
  hearts: { icon: 'icon-love', name: 'Hearts' },
  balloons: { icon: 'icon-birthday', name: 'Balloons' },
  eid: { icon: 'icon-eid', name: 'Eid Mubarak' },
  petals: { icon: 'icon-boishakh', name: 'Petals' },
  slam: { icon: 'icon-slam', name: 'Slam' },
  gentle: { icon: 'icon-gentle', name: 'Gentle' },
  ink: { icon: 'icon-ink', name: 'Invisible ink' },
};
const ON_SCREEN: readonly string[] = ['confetti', 'hearts', 'balloons', 'eid', 'petals'];

/** The drawing that stands for an effect in lists. The row around it carries the label. */
export function EffectIcon({ effect, size = 44, style }: { effect: PlayableEffect; size?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={style}><Image source={EFFECT_PICTURES[LABEL[effect].icon].src} fadeDuration={0} style={{ width: size, height: size }} /></View>;
}

/** The full effect behind a built-in word's emoji. The other phone only sends the emoji. */
export const effectOfEmoji = (emoji: string | null): ScreenEffect | null => WORD_PRESETS.find(p => p.emoji.replace(/\uFE0F/g, '') === emoji?.replace(/\uFE0F/g, ''))?.effect ?? null;

/** One piece, placed from the shared clock. Nothing here touches the JS thread while it plays. */
const Flying = React.memo(function Flying({ p, t, h }: { p: Piece; t: SharedValue<number>; h: number }) {
  const { move, x, y, vx, vy, delay, dur, turn, phase, size, tall } = p;
  const st = useAnimatedStyle(() => {
    const v = Math.min(1, Math.max(0, (t.value - delay) / dur));
    const s = (v * dur) / 1000;
    let tx = x, ty = y, rot = 0, flip = 0, scale = 1, o = v <= 0 || v >= 1 ? 0 : 1;
    const out = (from: number) => { 'worklet'; return v > from ? (1 - v) / (1 - from) : 1; };
    if (move === 'rise') {
      ty = h + 10 - (h + size * tall + 20) * (v * (0.72 + 0.28 * v));
      const sway = Math.sin(s * 1.5 + phase);
      tx = x + vx * sway; rot = turn * Math.cos(s * 1.5 + phase);
    } else if (move === 'float') {
      const e = 1 - (1 - v) * (1 - v);
      ty = h - (h - y) * e; tx = x + vx * Math.sin(s * 2.4 + phase); rot = turn * Math.sin(s * 2.4 + phase + 0.8);
      scale = Math.min(1, v * 6) * (1 + 0.08 * Math.sin(s * 9 + phase)); o *= out(0.68);
    } else if (move === 'drift') {
      ty = -size * 1.5 + (h + size * 3) * v; tx = x + vx * Math.sin(s * 1.7 + phase * 3);
      rot = turn * v; flip = phase * s * 95; o *= Math.min(1, out(0.88));
    } else if (move === 'rain') {
      ty = -size * 1.6 + (h + size * 2.6) * v * (0.55 + 0.45 * v); tx = x + vx * Math.sin(s * 2 + phase); rot = turn * Math.sin(s * 1.6 + phase); o *= out(0.9);
    } else if (move === 'burst') {
      // Shot out hard, slowed by the air, then gravity.
      const air = (1 - Math.exp(-2.6 * s)) / 0.98;
      tx = x + vx * air; ty = y + vy * air + h * 0.15 * s * s; rot = turn * v; flip = phase * s * 130; o *= out(0.8);
    } else if (move === 'popper') {
      const kick = Math.exp(-7 * Math.max(0, s - 0.24)) * (s > 0.24 ? 1 : 0);
      const grow = Math.min(1, s / 0.22);
      scale = grow * (2 - grow) * (1 + 0.16 * kick) * out(0.85); tx = x - phase * 12 * kick; ty = y + 12 * kick; o *= out(0.85);
    } else if (move === 'twinkle') {
      scale = Math.sin(v * Math.PI); rot = turn * v; o *= 1;
    } else if (move === 'hang') {
      // Falls on its string, bounces, swings to rest, and is pulled up again at the end.
      const fall = 1 - Math.exp(-4.2 * s) * Math.cos(7.5 * s);
      const up = v > 0.86 ? ((v - 0.86) / 0.14) * ((v - 0.86) / 0.14) : 0;
      const far = y + size * tall + 30;
      ty = -far + far * fall - far * up - 40; tx = x;
      rot = turn * phase * Math.exp(-0.55 * s) * Math.sin(2.6 * s + 0.6);
    }
    return { opacity: o, transform: [{ translateX: tx }, { translateY: ty }, { perspective: 500 }, { rotateZ: `${rot}deg` }, { rotateX: `${flip}deg` }, { scaleX: move === 'popper' ? scale * phase : scale }, { scaleY: scale }] };
  });
  const pic = p.picture ? EFFECT_PICTURES[p.picture].src : null;
  if (move === 'hang') {
    return (
      <Animated.View style={[styles.piece, { width: size, transformOrigin: 'top' }, st]}>
        <View style={{ alignSelf: 'center', width: 1.5, height: y + 40, backgroundColor: '#E8A41E' }} />
        <Image source={pic!} fadeDuration={0} style={{ width: size, height: size * tall, marginTop: p.picture === 'star' ? -size * 0.12 : p.picture === 'moon' ? -size * 0.02 : 0 }} />
      </Animated.View>
    );
  }
  return (
    <Animated.View style={[styles.piece, st]}>
      {pic ? <Image source={pic} fadeDuration={0} style={{ width: size, height: size * tall }} />
        : p.emoji ? <EmojiGlyph emoji={p.emoji} size={size / 1.16} />
          : <View style={{ width: size, height: size * tall, borderRadius: 1.5, backgroundColor: p.color }} />}
    </Animated.View>
  );
});

type Props = {
  effect: PlayableEffect | null;
  /** A person's own word: rain this emoji instead. */
  emoji?: string | null;
  /** Change this number to replay. */
  playKey?: number;
  /** Show the Reduce Motion version even when the phone setting is off (preview). */
  forceReduced?: boolean;
  onDone?: () => void;
};

/** Plays once over the thread without blocking touches. Reduce Motion shows a still picture and a label. */
export default function EffectPlayer({ effect, emoji, playKey = 0, forceReduced, onDone }: Props) {
  const c = useColors();
  const sys = useReducedMotion();
  const still = forceReduced || sys;
  const screen = effect && ON_SCREEN.includes(effect) ? (effect as ScreenEffect) : null;
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const [ended, setEnded] = useState(-1);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const t = useSharedValue(0);
  const sized = !!box && box.height > 0;
  // The keyboard changes the height while an effect plays: it keeps the size it started with.
  const pieces = useMemo(
    () => (still || !sized || !box ? [] : screen ? piecesFor(screen, box.width, box.height) : emoji && !effect ? rainOf(emoji, box.width, box.height) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [still, sized, screen, emoji, effect, playKey],
  );

  useEffect(() => {
    if (!effect && !emoji) return;
    if (!still && !sized) return;
    const ms = still ? 2500 : pieces.length ? lengthOf(pieces) : 1000;
    if (!still && pieces.length) { t.value = 0; t.value = withTiming(ms, { duration: ms, easing: Easing.linear }); }
    const timer = setTimeout(() => { setEnded(playKey); doneRef.current?.(); }, ms + 60);
    return () => clearTimeout(timer);
  }, [effect, emoji, playKey, still, sized, pieces, t]);

  if (!effect && !emoji) return null;
  const done = ended === playKey;
  if (still) {
    if (done && !forceReduced) return null;
    return (
      <Animated.View entering={FadeIn.duration(250)} pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', paddingTop: 24 }]} accessibilityLiveRegion="polite">
        {effect ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingLeft: 8, paddingRight: 16, minHeight: 48, borderRadius: 24, backgroundColor: c.cardBg, borderWidth: 1, borderColor: c.primaryStrong }} accessible accessibilityLabel={`${LABEL[effect].name} effect`}>
            <EffectIcon effect={effect} size={34} />
            <Text style={{ color: c.textPrimary, fontSize: 14, fontWeight: '600' }}>{`${LABEL[effect].name} effect`}</Text>
          </View>
        ) : <EmojiGlyph emoji={emoji!} size={64} />}
      </Animated.View>
    );
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} onLayout={e => setBox(e.nativeEvent.layout)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {done || !box ? null : pieces.map((p, i) => <Flying key={`${playKey}-${i}`} p={p} t={t} h={box.height} />)}
    </View>
  );
}

const styles = StyleSheet.create({ piece: { position: 'absolute', left: 0, top: 0 } });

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
      {still && label ? <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 4 }}>{label.name}</Text> : null}
    </View>
  );
}

export { EFFECTS };

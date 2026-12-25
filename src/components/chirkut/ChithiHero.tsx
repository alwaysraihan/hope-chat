/**
 * The top of your Chithi box: your envelope opens, a letter with your photo rises out of it, and a few hearts drift up.
 * It plays once when the box opens and again when you tap the envelope. Reduced motion and older phones: already open.
 */
import React, { useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, Copy, Heart, Send } from 'lucide-react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useAppTheme } from '../../context/ThemeContext';
import { Avatar, Button, haptic } from '../../ui';
import { Press, SPRING } from '../../ui/motion';
import WaxSeal from './WaxSeal';
import { useLightMotion } from './useLightMotion';

const W = 124;
const H = 80;
const FLAP = 46;

function DriftingHeart({ t, at, x, size }: { t: SharedValue<number>; at: number; x: number; size: number }) {
  const drift = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (t.value - at) / (1 - at)));
    return {
      opacity: interpolate(p, [0, 0.15, 0.7, 1], [0, 1, 0.8, 0]),
      transform: [{ translateY: -70 * p }, { translateX: Math.sin(p * 6 + x) * 6 }, { scale: 0.6 + p * 0.5 }],
    };
  });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, bottom: H - 10 }, drift]}><Heart size={size} color="#FF4E8C" fill="#FF4E8C" /></Animated.View>;
}

function Envelope({ name, photo, label }: { name: string; photo: string | null; label: string }) {
  const { light } = useLightMotion();
  const open = useSharedValue(light ? 1 : 0);
  const rise = useSharedValue(light ? 1 : 0);
  const hearts = useSharedValue(0);
  const seal = useSharedValue(1);

  const play = useCallback((wait: number) => {
    if (light) return;
    open.value = 0;
    rise.value = 0;
    hearts.value = 0;
    seal.value = withDelay(wait, withSequence(withTiming(1.25, { duration: 130 }), withSpring(1, SPRING.pop)));
    open.value = withDelay(wait + 150, withTiming(1, { duration: 420, easing: Easing.inOut(Easing.cubic) }));
    rise.value = withDelay(wait + 480, withSpring(1, { damping: 12, stiffness: 120, mass: 0.8 }));
    hearts.value = withDelay(wait + 620, withTiming(1, { duration: 1900, easing: Easing.out(Easing.quad) }));
  }, [light, open, rise, hearts, seal]);
  useEffect(() => play(350), [play]);

  // One flap folds away in front, the same flap comes up behind.
  const front = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0.001, 1 - open.value * 2) }] }));
  const behind = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0.001, open.value * 2 - 1) }] }));
  const letter = useAnimatedStyle(() => ({ transform: [{ translateY: 44 * (1 - rise.value) }, { rotate: `${-3 * rise.value}deg` }] }));
  const stamp = useAnimatedStyle(() => ({ transform: [{ scale: seal.value }] }));

  return (
    <Press scale={0.95} onPress={() => { haptic('light'); play(0); }} accessibilityRole="button" accessibilityLabel={label} style={styles.scene}>
      <Animated.View style={[styles.flapBack, behind]}>
        <Svg width={W} height={FLAP}><Path d={`M2 ${FLAP} L${W / 2 - 6} 4 Q${W / 2} 0 ${W / 2 + 6} 4 L${W - 2} ${FLAP}Z`} fill="#F27BA5" /></Svg>
      </Animated.View>
      <View style={styles.inside} />
      {/* Clipped at the envelope's foot, so the letter never shows below it. */}
      <View style={styles.window} pointerEvents="none">
        <Animated.View style={[styles.letter, letter]}>
          <Avatar uri={photo} name={name} size={40} />
          <View style={styles.line} />
          <View style={[styles.line, { width: 40 }]} />
        </Animated.View>
      </View>
      <Svg width={W} height={H} style={styles.body}>
        <Defs>
          <SvgGradient id="pocket" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FF86B2" /><Stop offset="1" stopColor="#FF4E8C" /></SvgGradient>
        </Defs>
        <Path d={`M0 8 L${W / 2 - 7} 48 Q${W / 2} 53 ${W / 2 + 7} 48 L${W} 8 V${H - 12} a12 12 0 0 1 -12 12 H12 a12 12 0 0 1 -12 -12Z`} fill="url(#pocket)" />
        <Path d={`M4 ${H - 5} L${W / 2 - 16} 42 M${W - 4} ${H - 5} L${W / 2 + 16} 42`} stroke="rgba(255,255,255,0.35)" strokeWidth={1.5} strokeLinecap="round" />
      </Svg>
      <Animated.View style={[styles.flapFront, front]}>
        <Svg width={W} height={FLAP + 6}><Path d={`M0 10 Q0 0 10 0 H${W - 10} Q${W} 0 ${W} 10 L${W / 2 + 7} ${FLAP + 2} Q${W / 2} ${FLAP + 7} ${W / 2 - 7} ${FLAP + 2}Z`} fill="#FF9DC0" /></Svg>
      </Animated.View>
      <Animated.View style={[styles.seal, stamp]}><WaxSeal size={34} /></Animated.View>
      <DriftingHeart t={hearts} at={0} x={14} size={13} />
      <DriftingHeart t={hearts} at={0.18} x={96} size={16} />
      <DriftingHeart t={hearts} at={0.34} x={70} size={11} />
    </Press>
  );
}

export default function ChithiHero({ name, photo, link, copied, bn, onCopy, onShare }: {
  name: string; photo: string | null; link: string; copied: boolean; bn: boolean; onCopy: () => void; onShare: () => void;
}) {
  const { isDark } = useAppTheme();
  const L = (en: string, bangla: string) => (bn ? bangla : en);
  const ink = isDark ? '#F8EDE6' : '#3B2430';
  const soft = isDark ? '#C9B6BC' : '#7A5666';
  return (
    <View style={styles.card}>
      <LinearGradient colors={isDark ? ['#33232B', '#221B1E'] : ['#FFF7EE', '#FFDDEA']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: ink }]} numberOfLines={2}>{name ? L(`${name}'s Chithi`, `${name}-এর চিঠি`) : L('My Chithi', 'আমার চিঠি')}</Text>
          <Text style={{ fontSize: 13, lineHeight: 18, color: soft }}>{L('Share your link and get letters', 'লিংক শেয়ার করো, চিঠি পাও')}</Text>
        </View>
        <Envelope name={name} photo={photo} label={L('Play the envelope again', 'খামটা আবার খোলো')} />
      </View>
      <View style={styles.actions}>
        <Press scale={0.97} feel="success" onPress={onCopy} accessibilityRole="button" accessibilityLabel={L('Copy my Chithi link', 'আমার চিঠি লিংক কপি করো')} style={[styles.link, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.85)' }]}>
          <Text style={{ flex: 1, fontSize: 13.5, fontWeight: '600', color: ink }} numberOfLines={1} ellipsizeMode="middle">{link.replace(/^https?:\/\//, '')}</Text>
          {copied ? <Check size={17} color="#1FB37A" strokeWidth={2.8} /> : <Copy size={16} color={soft} strokeWidth={2.2} />}
        </Press>
        <Button title={L('Share', 'শেয়ার')} size="md" icon={<Send size={16} color="#FFFFFF" strokeWidth={2.3} />} onPress={onShare} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginBottom: 16, borderRadius: 26, overflow: 'hidden', padding: 16, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  name: { fontFamily: 'Galada-Regular', fontSize: 25, lineHeight: 38 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  link: { flex: 1, height: 42, borderRadius: 21, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 8 },
  scene: { width: W, height: H + 58 },
  flapBack: { position: 'absolute', left: 0, bottom: H - 9, transformOrigin: 'bottom' },
  inside: { position: 'absolute', left: 0, bottom: 0, width: W, height: H, borderRadius: 12, backgroundColor: '#E0608F' },
  window: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 4, overflow: 'hidden', borderRadius: 12 },
  letter: { position: 'absolute', left: 17, width: W - 34, top: 8, height: 112, borderRadius: 8, backgroundColor: '#FFFDF8', alignItems: 'center', paddingTop: 9, gap: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: '#F0DCD0' },
  line: { width: 58, height: 4, borderRadius: 2, backgroundColor: '#F6D3DF' },
  body: { position: 'absolute', left: 0, bottom: 0 },
  flapFront: { position: 'absolute', left: 0, bottom: H - FLAP - 6, transformOrigin: 'top' },
  seal: { position: 'absolute', left: W / 2 - 17, bottom: H - 48 - 20 },
});

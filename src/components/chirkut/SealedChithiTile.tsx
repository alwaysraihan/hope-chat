/**
 * An unread চিঠি in the list: still sealed in its cover, nothing of the text shows.
 * Only who it's from and when; it gives a small wiggle now and then, asking to be opened.
 */
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { Reply } from 'lucide-react-native';
import FastImage from '@d11/react-native-fast-image';
import WaxSeal from './WaxSeal';
import { useLightMotion } from './useLightMotion';

const KRAFT = '#C9A577';

type Props = {
  width: number;
  height: number;
  coverUrl: string | null;
  from: string;
  time: string;
  hasGift: boolean;
  /** It answers a Chithi you sent. */
  isReply?: boolean;
  /** Staggers the wiggle so the whole grid doesn't move at once. */
  index: number;
  dark?: boolean;
  lang?: 'bn' | 'en';
};

export default function SealedChithiTile({ width, height, coverUrl, from, time, hasGift, isReply, index, dark, lang = 'bn' }: Props) {
  const W = width;
  const H = Math.round(width * 0.68);
  const flapH = Math.round(H * 0.56);

  const wiggle = useSharedValue(0);
  const { light } = useLightMotion();
  useEffect(() => {
    // Reduced motion / older phones: still. Otherwise a few nudges, then it rests (no endless loop).
    if (light) return;
    const step = (deg: number, ms: number) => withTiming(deg, { duration: ms, easing: Easing.inOut(Easing.quad) });
    wiggle.value = withDelay(
      600 + (index % 6) * 450,
      withRepeat(withSequence(step(-2.2, 140), step(2, 160), step(-1.2, 140), step(0, 140), withTiming(0, { duration: 3200 })), 3),
    );
  }, [index, wiggle, light]);
  const envStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${wiggle.value}deg` }] }));

  const ink = dark ? '#E5E7EB' : '#4B3A28';
  return (
    <View style={[styles.tile, { width, height }]}>
      <Animated.View renderToHardwareTextureAndroid style={[styles.env, { width: W, height: H }, envStyle]}>
        {coverUrl ? (
          <FastImage source={{ uri: coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: KRAFT }]} />
        )}
        <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="sh" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000" stopOpacity="0.24" />
              <Stop offset="1" stopColor="#000" stopOpacity="0.08" />
            </LinearGradient>
          </Defs>
          {/* side and bottom folds */}
          <Polygon points={`0,${H} ${W / 2},${H * 0.5} ${W},${H}`} fill="rgba(0,0,0,0.10)" />
          {/* the closed flap with its shadow edge */}
          <Polygon points={`0,0 ${W / 2},${flapH} ${W},0`} fill="url(#sh)" />
          <Polygon points={`0,0 ${W / 2},${flapH} ${W},0`} fill="none" stroke="rgba(0,0,0,0.28)" strokeWidth={1.5} />
        </Svg>
        <View style={[styles.seal, { left: W / 2 - 17, top: flapH - 19 }]}>
          <WaxSeal size={34} />
        </View>
      </Animated.View>

      <View style={styles.meta}>
        <Text style={[styles.from, { color: ink }]} numberOfLines={1}>
          {from}
        </Text>
        {isReply ? (
          <View style={styles.replyRow}>
            <Reply size={13} color={ink} />
            <Text style={[styles.reply, { color: ink }]} numberOfLines={1}>{lang === 'en' ? 'Replied to your Chithi' : 'তোমার চিঠির উত্তর'}</Text>
          </View>
        ) : null}
        <Text style={[styles.time, { color: dark ? '#9CA3AF' : '#8A7A66' }]} numberOfLines={1}>
          {hasGift ? `🎁 ${lang === 'en' ? 'with a gift' : 'উপহার সহ'} · ${time}` : time}
        </Text>
      </View>
      <View style={styles.newPill}>
        <Text style={styles.newText}>{lang === 'en' ? 'NEW' : 'নতুন'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  env: {
    borderRadius: 4,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
    backgroundColor: KRAFT,
  },
  seal: { position: 'absolute', width: 34, height: 34, shadowColor: '#3A0A12', shadowOpacity: 0.4, shadowRadius: 2, shadowOffset: { width: 1, height: 1 } },
  meta: { alignSelf: 'stretch', marginTop: 12, paddingHorizontal: 4 },
  from: { fontFamily: 'Galada-Regular', fontSize: 16 },
  replyRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reply: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  time: { fontSize: 11, marginTop: 1 },
  newPill: { position: 'absolute', top: 2, right: 0, backgroundColor: '#FF4E8C', borderRadius: 9, paddingHorizontal: 7, height: 18, justifyContent: 'center' },
  newText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
});

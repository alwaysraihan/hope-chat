/**
 * One person on the Book tab, two per row: a tall photo, who they are, what they offer and the price.
 * The card opens their details; the round button goes straight to booking (pink call, violet Hope Wish).
 */
import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import { useAppTheme } from '../../../context/ThemeContext';
import VerifiedBadge from '../../VerifiedBadge';
import { ServiceIcon, serviceColors, type Service } from './serviceColors';

/** Portrait photos: faces stay large, and two rows still fit on a phone. */
const RATIO = 1.18;

export type BookCardProps = {
  id: string;
  name: string;
  uri?: string | null;
  verified: boolean;
  /** Their work, or what they offer. */
  line: string;
  /** Bookable at any hour, already worded ("24/7"); null hides it. */
  anytime: string | null;
  price: string;
  fromWord: string | null;
  /** What the round button books. */
  service: Service;
  actionLabel: string;
  width: number;
  label: string;
  onOpen: (id: string) => void;
  onBook: (id: string, service: Service) => void;
};

export const BookCard = memo(function BookCard(p: BookCardProps) {
  const { colors: c, isDark } = useAppTheme();
  const [failed, setFailed] = useState(false);
  const tone = serviceColors(p.service, isDark);
  const height = Math.round(p.width * RATIO);
  return (
    <View style={{ width: p.width }}>
      <Pressable
        onPress={() => p.onOpen(p.id)}
        accessibilityRole="button"
        accessibilityLabel={p.label}
        style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
      >
        <View style={[s.photo, { height, backgroundColor: tone.tint }]}>
          {p.uri && !failed ? (
            <FastImage source={{ uri: p.uri }} style={s.fill as any} resizeMode="cover" transition="fade" onError={() => setFailed(true)} />
          ) : (
            <View style={[s.fill, s.mid]}>
              <Text style={[s.initial, { color: tone.solid }]}>{Array.from(p.name.trim())[0]?.toUpperCase() ?? '?'}</Text>
            </View>
          )}
          {/* A white photo on a white page still needs an edge. */}
          <View pointerEvents="none" style={[s.fill, s.edge, { borderColor: c.hairline }]} />
          {p.anytime ? (
            <View style={s.pill}>
              <View style={[s.dot, { backgroundColor: c.success }]} />
              <Text style={s.pillText}>{p.anytime}</Text>
            </View>
          ) : null}
        </View>
        <View style={s.nameRow}>
          <Text style={[s.name, { color: c.textPrimary }]} numberOfLines={1}>{p.name}</Text>
          {p.verified ? <VerifiedBadge size={15} /> : null}
        </View>
        <Text style={[s.line, { color: c.textSecondary }]} numberOfLines={1}>{p.line}</Text>
        <Text style={[s.price, { color: c.textPrimary }]} numberOfLines={1}>
          {p.fromWord ? <Text style={[s.from, { color: c.textSecondary }]}>{p.fromWord} </Text> : null}
          {p.price}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => p.onBook(p.id, p.service)}
        accessibilityRole="button"
        accessibilityLabel={p.actionLabel}
        hitSlop={6}
        style={({ pressed }) => [s.book, { top: height - 50, backgroundColor: tone.solid, transform: [{ scale: pressed ? 0.9 : 1 }] }]}
      >
        <ServiceIcon service={p.service} size={18} />
      </Pressable>
    </View>
  );
});

/** Same shape as a card, shown only while the very first load runs. */
export function BookCardSkeleton({ width }: { width: number }) {
  const { colors: c } = useAppTheme();
  const bar = (w: number, h: number, top: number) => <View style={{ width: w, height: h, borderRadius: h / 2, marginTop: top, backgroundColor: c.surface2 }} />;
  return (
    <View style={{ width }}>
      <View style={[s.photo, { height: Math.round(width * RATIO), backgroundColor: c.surface2 }]} />
      {bar(width * 0.7, 13, 13)}
      {bar(width * 0.5, 11, 8)}
      {bar(width * 0.35, 13, 9)}
    </View>
  );
}

const s = StyleSheet.create({
  photo: { borderRadius: 20, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  mid: { alignItems: 'center', justifyContent: 'center' },
  edge: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  initial: { fontSize: 56, fontWeight: '800' },
  pill: { position: 'absolute', left: 10, top: 10, height: 24, borderRadius: 12, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.94)' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontSize: 12, fontWeight: '700', color: '#0E0F14' },
  book: { position: 'absolute', right: 10, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, paddingHorizontal: 2 },
  name: { fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: -0.2, flexShrink: 1 },
  // Fixed line heights: Bangla and English lines would otherwise sit at different heights side by side.
  line: { fontSize: 13.5, lineHeight: 19, marginTop: 1, paddingHorizontal: 2 },
  price: { fontSize: 15, lineHeight: 21, fontWeight: '700', marginTop: 3, paddingHorizontal: 2 },
  from: { fontSize: 13.5, fontWeight: '400' },
});

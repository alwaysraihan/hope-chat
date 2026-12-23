/**
 * Prototype .bkc, two per row: photo with the role on it, who, when and how much.
 * The card opens the person's details; the buttons go straight to what they offer.
 */
import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Gift, Video } from 'lucide-react-native';
import FastImage from '@d11/react-native-fast-image';
import { radius } from '../../../ui';
import { useAppTheme } from '../../../context/ThemeContext';
import VerifiedBadge from '../../VerifiedBadge';

const COVERS = ['#0A84FF', '#7C5CFF', '#1FB37A', '#FF9F0A', '#3A3A44'];

export type BookCardProps = {
  id: string;
  name: string;
  uri?: string | null;
  verified: boolean;
  role: string | null;
  /** When they can be booked, already worded. */
  when: string;
  /** Green dot before `when`: bookable at any hour. */
  open: boolean;
  price: string;
  fromWord: string | null;
  /** What they offer: a button each. */
  call: boolean;
  wish: boolean;
  words: { call: string; wish: string };
  width: number;
  label: string;
  onOpen: (id: string) => void;
  onCall: (id: string) => void;
  onWish: (id: string) => void;
};

export const BookCard = memo(function BookCard(p: BookCardProps) {
  const { colors: c, isDark } = useAppTheme();
  const [failed, setFailed] = useState(false);
  const photo = !!p.uri && !failed;
  const action = (Icon: typeof Video, title: string, onPress: (id: string) => void) => (
    <Pressable
      onPress={() => onPress(p.id)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${p.name}`}
      hitSlop={{ top: 4, bottom: 6 }}
      style={({ pressed }) => [s.act, { backgroundColor: c.primary + (isDark ? '33' : '1A'), opacity: pressed ? 0.6 : 1 }]}
    >
      <Icon size={16} color={c.primary} strokeWidth={2.3} />
      <Text style={[s.actText, { color: c.textPrimary }]} numberOfLines={1}>{title}</Text>
    </Pressable>
  );
  return (
    <View style={[s.card, { width: p.width, backgroundColor: c.cardBg, borderColor: c.hairline }, !isDark && s.shadow]}>
      <Pressable
        onPress={() => p.onOpen(p.id)}
        accessibilityRole="button"
        accessibilityLabel={p.label}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
      <View style={[s.cover, { height: Math.round(p.width * 0.95), backgroundColor: c.surface2 }]}>
        {photo ? (
          <FastImage source={{ uri: p.uri as string }} style={s.fill as any} resizeMode="cover" onError={() => setFailed(true)} />
        ) : (
          <LinearGradient colors={[COVERS[p.name.length % COVERS.length], c.primary]} style={[s.fill, s.mid]}>
            <Text style={s.initial}>{Array.from(p.name.trim())[0]?.toUpperCase() ?? '?'}</Text>
          </LinearGradient>
        )}
        {p.role ? (
          <View style={s.role}>
            <Text style={s.roleText} numberOfLines={1}>{p.role}</Text>
          </View>
        ) : null}
      </View>
      <View style={s.body}>
        <View style={s.nameRow}>
          <Text style={[s.name, { color: c.textPrimary }]} numberOfLines={1}>{p.name}</Text>
          {p.verified ? <VerifiedBadge size={14} /> : null}
        </View>
        <View style={s.whenRow}>
          {p.open ? <View style={[s.dot, { backgroundColor: c.success }]} /> : null}
          <Text style={[s.when, { color: c.textSecondary }]} numberOfLines={1}>{p.when}</Text>
        </View>
        <View style={s.priceBox}>
          {p.fromWord ? <Text style={[s.from, { color: c.textSecondary }]}>{p.fromWord}</Text> : null}
          <Text style={[s.price, { color: c.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{p.price}</Text>
        </View>
      </View>
      </Pressable>
      <View style={s.acts}>
        {p.call ? action(Video, p.words.call, p.onCall) : null}
        {p.wish ? action(Gift, p.words.wish, p.onWish) : null}
      </View>
    </View>
  );
});

/** Same shape as a card, shown only while the very first load runs. */
export function BookCardSkeleton({ width }: { width: number }) {
  const { colors: c } = useAppTheme();
  const bar = (w: number, h: number) => <View style={{ width: w, height: h, borderRadius: h / 2, backgroundColor: c.surface2 }} />;
  return (
    <View style={[s.card, { width, backgroundColor: c.cardBg, borderColor: c.hairline }]}>
      <View style={{ height: Math.round(width * 0.95), backgroundColor: c.surface2 }} />
      <View style={[s.body, { gap: 9 }]}>
        {bar(width * 0.6, 13)}
        {bar(width * 0.45, 11)}
        {bar(width * 0.35, 15)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth },
  shadow: { shadowColor: '#0B0B12', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  cover: { borderTopLeftRadius: radius.card - 1, borderTopRightRadius: radius.card - 1, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  mid: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 54, fontWeight: '800', color: 'rgba(255,255,255,0.92)' },
  role: { position: 'absolute', left: 10, bottom: 10, maxWidth: '86%', minHeight: 26, borderRadius: 13, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.58)' },
  roleText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  body: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  when: { fontSize: 13, flexShrink: 1 },
  priceBox: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 6 },
  from: { fontSize: 13 },
  price: { fontSize: 15.5, fontWeight: '800', flexShrink: 1 },
  acts: { marginTop: 'auto', flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingBottom: 10 },
  act: { flex: 1, height: 36, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 6 },
  actText: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
});

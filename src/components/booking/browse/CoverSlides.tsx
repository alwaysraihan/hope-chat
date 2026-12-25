/**
 * Top of the Book tab: a few people to swipe through, each with their own Hopenity cover,
 * their photo over its edge, and one button to book. The card opens their details.
 */
import React, { memo, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import FastImage from '@d11/react-native-fast-image';
import LinearGradient from 'react-native-linear-gradient';
import { useAppTheme } from '../../../context/ThemeContext';
import { fetchPublicPerson } from '../../../services/premiumCallService';
import { Avatar } from '../../../ui';
import VerifiedBadge from '../../VerifiedBadge';
import { ServiceIcon, serviceColors, type Service } from './serviceColors';

const kv = createMMKV({ id: 'hopechat-booking-covers-v1' });
const asked = new Set<string>();
const GAP = 12;
const FACE = 64;

/** Their cover: the saved one at once, checked again once each time the app runs. */
function useCover(userId: string): string | null {
  const [cover, setCover] = useState<string | null>(() => kv.getString(userId) || null);
  useEffect(() => {
    if (asked.has(userId)) return;
    asked.add(userId);
    let live = true;
    fetchPublicPerson(userId).then(p => {
      if (!p) {
        asked.delete(userId); // could not be read: ask again next time
        return;
      }
      kv.set(userId, p.cover ?? '');
      if (live) setCover(p.cover);
    });
    return () => { live = false; };
  }, [userId]);
  return cover;
}

export type Slide = {
  id: string;
  name: string;
  uri: string | null;
  verified: boolean;
  line: string;
  price: string;
  fromWord: string | null;
  service: Service;
  /** Word on the button. */
  action: string;
  actionLabel: string;
  label: string;
};

type Handlers = { onOpen: (id: string) => void; onBook: (id: string, service: Service) => void };

const CoverSlide = memo(function CoverSlide({ slide: p, width, onOpen, onBook }: { slide: Slide; width: number } & Handlers) {
  const { colors: c, isDark } = useAppTheme();
  const cover = useCover(p.id);
  const [failed, setFailed] = useState<string | null>(null);
  const tone = serviceColors(p.service, isDark);
  return (
    <View style={{ width }}>
      <Pressable
        onPress={() => onOpen(p.id)}
        accessibilityRole="button"
        accessibilityLabel={p.label}
        style={({ pressed }) => [s.card, { backgroundColor: c.surface, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
      >
        <View style={{ height: Math.round(width * 0.46), backgroundColor: c.surface2 }}>
          {cover && cover !== failed ? (
            <FastImage source={{ uri: cover }} style={s.fill as any} resizeMode="cover" onError={() => setFailed(cover)} />
          ) : (
            <LinearGradient colors={['#7C5CFF', c.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.fill} />
          )}
        </View>
        <View style={[s.face, { backgroundColor: c.surface }]}>
          <Avatar uri={p.uri} name={p.name} size={FACE} />
        </View>
        <View style={s.info}>
          <View style={s.nameRow}>
            <Text style={[s.name, { color: c.textPrimary }]} numberOfLines={1}>{p.name}</Text>
            {p.verified ? <VerifiedBadge size={16} /> : null}
          </View>
          <Text style={[s.line, { color: c.textSecondary }]} numberOfLines={1}>{p.line}</Text>
          <Text style={[s.price, { color: c.textPrimary }]} numberOfLines={1}>
            {p.fromWord ? <Text style={[s.from, { color: c.textSecondary }]}>{p.fromWord} </Text> : null}
            {p.price}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => onBook(p.id, p.service)}
        accessibilityRole="button"
        accessibilityLabel={p.actionLabel}
        style={({ pressed }) => [s.book, { backgroundColor: tone.solid, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
      >
        <ServiceIcon service={p.service} size={16} />
        <Text style={s.bookText}>{p.action}</Text>
      </Pressable>
    </View>
  );
});

/** `width` is the screen's; the next slide always peeks in, which shows there is more to swipe. */
export function CoverSlides({ slides, width, side, ...handlers }: { slides: Slide[]; width: number; side: number } & Handlers) {
  const w = slides.length > 1 ? Math.min(width - side * 2 - 28, 380) : width - side * 2;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={w + GAP}
      decelerationRate="fast"
      style={{ marginHorizontal: -side }}
      contentContainerStyle={{ paddingHorizontal: side, gap: GAP }}
    >
      {slides.map(x => <CoverSlide key={x.id} slide={x} width={w} {...handlers} />)}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 24, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  face: { width: FACE + 8, height: FACE + 8, borderRadius: FACE / 2 + 4, padding: 4, marginLeft: 12, marginTop: -(FACE / 2 + 8) },
  info: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 14 },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.3, flexShrink: 1 },
  // Room on the right for the button beside these two lines.
  line: { fontSize: 14, lineHeight: 20, paddingRight: 130 },
  price: { fontSize: 15.5, lineHeight: 22, fontWeight: '700', marginTop: 2, paddingRight: 130 },
  from: { fontSize: 14, fontWeight: '400' },
  book: { position: 'absolute', right: 14, bottom: 14, height: 44, borderRadius: 22, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 7 },
  bookText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});

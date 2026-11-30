/**
 * Booking tab: every premium profile you can book, as cards, in the admin's
 * categories (All, Doctor, Influencer, ...). A card opens the existing booking
 * flow (BookCall) or Hope Wish.
 *
 * The directory is cached on the device and shown instantly, then refreshed in
 * the background; the server serves it from memory, so this is cheap.
 */
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import FastImage from '@d11/react-native-fast-image';
import { useFocusEffect } from '@react-navigation/native';
import { createMMKV } from 'react-native-mmkv';
import { CalendarCheck, Clock, Video } from 'lucide-react-native';
import { useAppTheme, useColors, type AppColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import {
  fetchMyBookings,
  fetchPremiumDirectory,
  isBookingActive,
  type PremiumCard,
  type PremiumDirectory,
} from '../services/premiumCallService';
import { convertFromUSD, currencyForCountry } from '../utils/currency';
import VerifiedBadge from '../components/VerifiedBadge';
import { IC_PROFILE } from '../assets';

const kv = createMMKV({ id: 'hopechat-premium-directory-v1' });
function readCached(): PremiumDirectory | null {
  try {
    const raw = kv.getString('dir');
    return raw ? (JSON.parse(raw) as PremiumDirectory) : null;
  } catch {
    return null;
  }
}

const ALL = -1;

type CardProps = {
  card: PremiumCard;
  width: number;
  currency: string;
  colors: AppColors;
  isDark: boolean;
  onBook: (c: PremiumCard) => void;
  onWish: (c: PremiumCard) => void;
};

const ProfileCard = memo(function ProfileCard({ card, width, currency, colors, isDark, onBook, onWish }: CardProps) {
  const from = card.fromPrice != null ? convertFromUSD(card.fromPrice, currency).display : null;
  const wish = card.hopeWishPrice != null ? convertFromUSD(card.hopeWishPrice, currency).display : null;
  const sub = card.expertise.length ? card.expertise.slice(0, 2).join(' · ') : card.bio ?? '';
  return (
    <Pressable
      onPress={() => (from ? onBook(card) : onWish(card))}
      style={({ pressed }) => [
        s.card,
        { width, backgroundColor: isDark ? '#141416' : '#FFFFFF', borderColor: isDark ? '#232327' : '#EEEEF2' },
        pressed && { transform: [{ scale: 0.98 }] },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Book ${card.name}`}
    >
      <FastImage
        source={card.image ? { uri: card.image } : IC_PROFILE}
        style={[s.photo, { height: width * 0.92 }]}
        resizeMode={FastImage.resizeMode.cover}
      />
      {card.anytime ? (
        <View style={s.anytime}>
          <Clock size={11} color="#FFFFFF" />
          <Text style={s.anytimeText}>24/7</Text>
        </View>
      ) : null}
      <View style={s.cardBody}>
        <View style={s.nameRow}>
          <Text style={[s.name, { color: colors.textPrimary }]} numberOfLines={1}>
            {card.name}
          </Text>
          {card.verified ? <VerifiedBadge size={14} /> : null}
        </View>
        {sub ? (
          <Text style={[s.sub, { color: colors.textSecondary }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
        <View style={s.actions}>
          {from ? (
            <Pressable onPress={() => onBook(card)} style={[s.btn, { backgroundColor: colors.primary }]} hitSlop={4}>
              <CalendarCheck size={13} color="#FFFFFF" />
              <Text style={s.btnText} numberOfLines={1}>{from}+</Text>
            </Pressable>
          ) : null}
          {wish ? (
            <Pressable
              onPress={() => onWish(card)}
              style={[s.btn, s.btnGhost, { borderColor: colors.primary, flex: from ? 0 : 1 }]}
              hitSlop={4}
              accessibilityLabel={`Hope Wish ${wish}`}
            >
              <Video size={13} color={colors.primary} />
              {from ? null : <Text style={[s.btnText, { color: colors.primary }]}>{wish}</Text>}
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});

const BookingScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const colors = useColors();
  const { isDark } = useAppTheme();
  const { lang } = useLanguage();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const currency = useMemo(() => currencyForCountry(profile?.country), [profile?.country]);

  const [dir, setDir] = useState<PremiumDirectory | null>(readCached);
  const [loading, setLoading] = useState(dir == null);
  const [refreshing, setRefreshing] = useState(false);
  const [cat, setCat] = useState<number>(ALL);
  const [activeBookings, setActiveBookings] = useState(0);

  const load = useCallback(async () => {
    const d = await fetchPremiumDirectory();
    if (d) {
      setDir(d);
      try {
        kv.set('dir', JSON.stringify(d));
      } catch {
        /* best-effort */
      }
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      Promise.all([fetchMyBookings('caller', token), fetchMyBookings('callee', token)]).then(([a, b]) =>
        setActiveBookings([...a, ...b].filter(x => isBookingActive(x)).length),
      );
    }, [token]),
  );

  // A category the admin removed while this tab was open falls back to All.
  useEffect(() => {
    if (cat !== ALL && dir && !dir.categories.some(c => c.id === cat)) setCat(ALL);
  }, [dir, cat]);

  const ids = useMemo(() => {
    if (!dir) return [];
    if (cat === ALL) return dir.all;
    return dir.categories.find(c => c.id === cat)?.members ?? [];
  }, [dir, cat]);
  const cards = useMemo(() => ids.map(id => dir?.profiles[id]).filter((c): c is PremiumCard => !!c), [ids, dir]);

  const gap = 12;
  const cardW = Math.floor((width - 16 * 2 - gap) / 2);

  const onBook = useCallback(
    (c: PremiumCard) => navigation.navigate('BookCall', { targetUserId: c.userId, targetName: c.name, targetAvatar: c.image }),
    [navigation],
  );
  const onWish = useCallback(
    (c: PremiumCard) => navigation.navigate('HopeWish', { targetUserId: c.userId, targetName: c.name, targetAvatar: c.image }),
    [navigation],
  );

  const chips = useMemo(
    () => [
      { id: ALL, label: lang === 'bn' ? 'সব' : 'All' },
      ...(dir?.categories ?? [])
        .filter(c => c.members.length > 0)
        .map(c => ({ id: c.id, label: `${c.emoji ? `${c.emoji} ` : ''}${lang === 'bn' && c.nameBn ? c.nameBn : c.name}` })),
    ],
    [dir, lang],
  );

  return (
    <View style={[s.root, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={[s.title, { color: colors.textPrimary }]}>{lang === 'bn' ? 'বুকিং' : 'Booking'}</Text>
          <Text style={[s.subtitle, { color: colors.textSecondary }]}>
            {lang === 'bn' ? 'পছন্দের মানুষের সাথে কল বুক করো' : 'Book a call with people you love'}
          </Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate('MyBookings')}
          style={[s.mine, { backgroundColor: isDark ? '#1C1C1E' : '#F2F2F5' }]}
          accessibilityRole="button"
          accessibilityLabel={`My bookings${activeBookings ? `, ${activeBookings} active` : ''}`}
        >
          <CalendarCheck size={16} color={colors.textPrimary} />
          <Text style={[s.mineText, { color: colors.textPrimary }]}>{lang === 'bn' ? 'আমার বুকিং' : 'My bookings'}</Text>
          {activeBookings > 0 ? (
            <View style={[s.mineBadge, { backgroundColor: colors.primary }]}>
              <Text style={s.mineBadgeText}>{activeBookings}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {chips.length > 1 ? (
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            {chips.map(ch => {
              const on = ch.id === cat;
              return (
                <Pressable
                  key={ch.id}
                  onPress={() => setCat(ch.id)}
                  style={[s.chip, { backgroundColor: on ? colors.primary : isDark ? '#1C1C1E' : '#EEEEF2' }]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[s.chipText, { color: on ? '#FFFFFF' : colors.textPrimary }]}>{ch.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={cards}
          keyExtractor={c => c.userId}
          numColumns={2}
          columnWrapperStyle={{ gap, paddingHorizontal: 16 }}
          contentContainerStyle={{ gap, paddingTop: 4, paddingBottom: 24, flexGrow: 1 }}
          renderItem={({ item }) => (
            <ProfileCard card={item} width={cardW} currency={currency} colors={colors} isDark={isDark} onBook={onBook} onWish={onWish} />
          )}
          initialNumToRender={8}
          windowSize={7}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={s.center}>
              <Text style={s.emptyEmoji}>📅</Text>
              <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>
                {lang === 'bn' ? 'এখনো কেউ নেই' : 'No one here yet'}
              </Text>
              <Text style={[s.emptySub, { color: colors.textSecondary }]}>
                {lang === 'bn' ? 'শীঘ্রই প্রিমিয়াম প্রোফাইল আসছে।' : 'Premium profiles will show up here soon.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const s = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { fontSize: 13, marginTop: 2 },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 18 },
  mineText: { fontSize: 13, fontWeight: '700' },
  mineBadge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  mineBadgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  chips: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center' },
  chipText: { fontSize: 13.5, fontWeight: '700' },
  card: { borderRadius: 18, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  photo: { width: '100%', backgroundColor: '#E5E5EA' },
  anytime: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(16,185,129,0.92)',
    borderRadius: 10,
    paddingHorizontal: 7,
    height: 20,
  },
  anytimeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  cardBody: { padding: 10, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  sub: { fontSize: 12 },
  actions: { flexDirection: 'row', gap: 6, marginTop: 6 },
  btn: { flex: 1, height: 32, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 10 },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1.5 },
  btnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyEmoji: { fontSize: 40 },
  emptyTitle: { fontSize: 18, fontWeight: '800', marginTop: 8 },
  emptySub: { fontSize: 13.5, marginTop: 4, textAlign: 'center' },
});

export default BookingScreen;

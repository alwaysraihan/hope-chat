/**
 * Booking tab: every premium profile you can book, as a plain list of rows, in the admin's
 * categories (All, Doctor, Influencer, ...). A card opens the existing booking
 * flow (BookCall) or Hope Wish.
 *
 * The directory is cached on the device and shown instantly, then refreshed in
 * the background; the server serves it from memory, so this is cheap.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { createMMKV } from 'react-native-mmkv';
import { CalendarCheck } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Chip, CountBadge, ErrorState, IconButton, LargeTitleHeader, SearchField } from '../ui';
import { ProfileRow } from '../components/booking/browse/ProfileRow';
import { nextFreeLine } from '../components/booking/browse/nextFree';
import { HopeWishRow } from '../components/booking/browse/HopeWishRow';
import { nextFreeLabel } from '../services/v2/bookingCaller';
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

const BookingScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const colors = useColors();
  const { lang } = useLanguage();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const currency = useMemo(() => currencyForCountry(profile?.country), [profile?.country]);

  const [dir, setDir] = useState<PremiumDirectory | null>(readCached);
  const [loading, setLoading] = useState(dir == null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [cat, setCat] = useState<number>(ALL);
  const [activeBookings, setActiveBookings] = useState(0);
  const [query, setQuery] = useState('');
  const [wishOnly, setWishOnly] = useState(false);

  const load = useCallback(async () => {
    const d = await fetchPremiumDirectory();
    setLoadFailed(!d);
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
  const cards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ids
      .map(id => dir?.profiles[id])
      .filter((c): c is PremiumCard => !!c)
      .filter(c => !wishOnly || c.hopeWishPrice != null)
      .filter(c => !q || c.name.toLowerCase().includes(q) || c.expertise.some(e => e.toLowerCase().includes(q)));
  }, [ids, dir, query, wishOnly]);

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
        .map(c => ({ id: c.id, label: lang === 'bn' && c.nameBn ? c.nameBn : c.name })),
    ],
    [dir, lang],
  );

  return (
    <View style={[s.root, { backgroundColor: colors.white }]}>
      <LargeTitleHeader
        title={lang === 'bn' ? 'বুকিং' : 'Book'}
        right={
          <View>
            <IconButton
              onPress={() => navigation.navigate('MyBookings')}
              label={`My bookings${activeBookings ? `, ${activeBookings} active` : ''}`}
              icon={<CalendarCheck size={22} color={colors.textPrimary} />}
            />
            {activeBookings > 0 ? (
              <View style={{ position: 'absolute', top: 0, right: 0 }}>
                <CountBadge count={activeBookings} />
              </View>
            ) : null}
          </View>
        }
      >
        <SearchField placeholder="Search doctors, creators, experts" value={query} onChangeText={setQuery} />
        {chips.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            {chips.map(ch => (
              <Chip key={ch.id} label={ch.label} active={ch.id === cat} onPress={() => setCat(ch.id)} />
            ))}
          </ScrollView>
        ) : null}
      </LargeTitleHeader>

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={cards}
          keyExtractor={c => c.userId}
          contentContainerStyle={{ paddingTop: 6, paddingBottom: 24, flexGrow: 1 }}
          contentInsetAdjustmentBehavior="automatic"
          renderItem={({ item, index }) => {
            const from = item.fromPrice != null ? convertFromUSD(item.fromPrice, currency).display : null;
            const wish = item.hopeWishPrice != null ? convertFromUSD(item.hopeWishPrice, currency).display : null;
            const bookable = from != null;
            const first = index === 0;
            const last = index === cards.length - 1;
            return (
              <View
                style={[
                  s.rowWrap,
                  { backgroundColor: colors.cardBg },
                  first && s.rowFirst,
                  last && s.rowLast,
                ]}
              >
                <ProfileRow
                  name={item.name}
                  uri={item.image}
                  verified={item.verified}
                  role={item.expertise[0] ?? null}
                  nextFree={bookable ? nextFreeLine(nextFreeLabel(item)) : 'Hope Wish only'}
                  price={bookable ? `from ${from}` : wish ?? ''}
                  anytime={item.anytime}
                  first={first}
                  onPress={() => (bookable ? onBook(item) : onWish(item))}
                />
              </View>
            );
          }}
          ListFooterComponent={<HopeWishRow active={wishOnly} onPress={() => setWishOnly(v => !v)} />}
          initialNumToRender={8}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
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
            loadFailed && !dir ? (
              <ErrorState onRetry={() => { setLoading(true); void load(); }} />
            ) : (
            <View style={s.center}>
              <Text style={[s.emptyTitle, { color: colors.textPrimary }]}>
                {lang === 'bn' ? 'এখনো কেউ নেই' : 'No one here yet'}
              </Text>
              <Text style={[s.emptySub, { color: colors.textSecondary }]}>
                {lang === 'bn' ? 'শীঘ্রই প্রিমিয়াম প্রোফাইল আসছে।' : 'Premium profiles will show up here soon.'}
              </Text>
            </View>
            )
          }
        />
      )}
    </View>
  );
};

const s = StyleSheet.create({
  root: { flex: 1 },
  chips: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
  rowWrap: { marginHorizontal: 14, overflow: 'hidden' },
  rowFirst: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  rowLast: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '800', marginTop: 8 },
  emptySub: { fontSize: 13.5, marginTop: 4, textAlign: 'center' },
});

export default BookingScreen;

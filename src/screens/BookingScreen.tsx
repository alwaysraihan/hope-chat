/**
 * Booking tab (prototype `booking`): everyone you can book, two cards per row, in
 * the admin's categories plus Hope Wish and 24/7. A card opens the person's details
 * (BookingPerson); its buttons go straight to the call booking or Hope Wish.
 *
 * The directory is cached on the device and shown instantly, then refreshed in
 * the background. It is one small answer, so search covers everyone at once and
 * scrolling adds PAGE more cards (and their photos) at a time.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { createMMKV } from 'react-native-mmkv';
import { CalendarCheck, Search, Users } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Chip, CountBadge, EmptyState, ErrorState, IconButton, LargeTitleHeader, SearchField } from '../ui';
import { BookCard, BookCardSkeleton } from '../components/booking/browse/BookCard';
import { ALL, ANYTIME, PAGE, WISH, browseCards, roleOf } from '../components/booking/browse/browseList';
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
import { useTabBarSpace } from '../components/CustomTabBar';

const kv = createMMKV({ id: 'hopechat-premium-directory-v1' });
function readCached(): PremiumDirectory | null {
  try {
    const raw = kv.getString('dir');
    return raw ? (JSON.parse(raw) as PremiumDirectory) : null;
  } catch {
    return null;
  }
}

const GAP = 12;
const SIDE = 16;

// Button words: short when a card has two, full when it has one.
const BOTH_EN = { call: 'Call', wish: 'Wish' };
const ONE_EN = { call: 'Video call', wish: 'Hope Wish' };
const BOTH_BN = { call: 'কল', wish: 'উইশ' };
const ONE_BN = { call: 'ভিডিও কল', wish: 'Hope Wish' };

const BookingScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const colors = useColors();
  const tabBarSpace = useTabBarSpace();
  const { lang } = useLanguage();
  const bn = lang === 'bn';
  const { width } = useWindowDimensions();
  const cardW = Math.floor((width - SIDE * 2 - GAP) / 2);
  const listRef = useRef<FlatList<PremiumCard>>(null);
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const myId = profile?.userId;
  const currency = useMemo(() => currencyForCountry(profile?.country), [profile?.country]);

  const [dir, setDir] = useState<PremiumDirectory | null>(readCached);
  const [loading, setLoading] = useState(dir == null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [cat, setCat] = useState<number>(ALL);
  const [activeBookings, setActiveBookings] = useState(0);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);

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
    if (cat > 0 && dir && !dir.categories.some(c => c.id === cat)) setCat(ALL);
  }, [dir, cat]);

  // Nobody can book themselves, so your own card stays out of your list.
  const cards = useMemo(() => browseCards(dir, cat, query).filter(c => c.userId !== myId), [dir, cat, query, myId]);
  const visible = useMemo(() => cards.slice(0, shown), [cards, shown]);

  // A new chip or search starts again from the top.
  useEffect(() => {
    setShown(PAGE);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [cat, query]);

  const onOpen = useCallback(
    (id: string) => {
      const c = dir?.profiles[id];
      if (c)
        navigation.navigate('BookingPerson', {
          userId: c.userId, name: c.name, image: c.image, verified: c.verified, username: c.username, role: roleOf(dir, c, bn),
        });
    },
    [dir, bn, navigation],
  );
  const start = useCallback(
    (screen: 'BookCall' | 'HopeWish', id: string) => {
      const c = dir?.profiles[id];
      if (c) navigation.navigate(screen, { targetUserId: c.userId, targetName: c.name, targetAvatar: c.image });
    },
    [dir, navigation],
  );
  const onCall = useCallback((id: string) => start('BookCall', id), [start]);
  const onWish = useCallback((id: string) => start('HopeWish', id), [start]);

  const chips = useMemo(() => {
    const all = Object.values(dir?.profiles ?? {});
    return [
      { id: ALL, label: bn ? 'সব' : 'All' },
      ...(all.some(c => c.anytime && c.fromPrice != null) ? [{ id: ANYTIME, label: bn ? '২৪/৭' : '24/7' }] : []),
      ...(all.some(c => c.hopeWishPrice != null) ? [{ id: WISH, label: 'Hope Wish' }] : []),
      ...(dir?.categories ?? [])
        .filter(c => c.members.length > 0)
        .map(c => ({ id: c.id, label: bn && c.nameBn ? c.nameBn : c.name })),
    ];
  }, [dir, bn]);

  const renderCard = useCallback(
    ({ item }: { item: PremiumCard }) => {
      const wish = cat === WISH || item.fromPrice == null;
      const usd = wish ? item.hopeWishPrice : item.fromPrice;
      const price = usd != null ? convertFromUSD(usd, currency).display : '';
      const from = wish ? null : bn ? 'শুরু' : 'from';
      const when = wish ? (bn ? 'ভিডিও শুভেচ্ছা' : 'Video message') : item.anytime ? (bn ? '২৪/৭ বুক করা যায়' : 'Available 24/7') : bn ? 'খালি সময় দেখো' : 'See open times';
      const role = roleOf(dir, item, bn);
      return (
        <BookCard
          id={item.userId}
          name={item.name}
          uri={item.image}
          verified={item.verified}
          role={role}
          when={when}
          open={!wish && item.anytime}
          price={price}
          fromWord={from}
          call={item.fromPrice != null}
          wish={item.hopeWishPrice != null}
          words={item.fromPrice != null && item.hopeWishPrice != null ? (bn ? BOTH_BN : BOTH_EN) : bn ? ONE_BN : ONE_EN}
          width={cardW}
          label={[item.name, role, when, `${from ? `${from} ` : ''}${price}`].filter(Boolean).join('. ')}
          onOpen={onOpen}
          onCall={onCall}
          onWish={onWish}
        />
      );
    },
    [cat, currency, bn, dir, cardW, onOpen, onCall, onWish],
  );

  const searching = query.trim().length > 0;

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
        <SearchField
          placeholder={bn ? 'ডাক্তার, ক্রিয়েটর, এক্সপার্ট খোঁজো' : 'Search doctors, creators, experts'}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
        {chips.length > 1 ? (
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            {chips.map(ch => (
              <Chip key={ch.id} label={ch.label} active={ch.id === cat} onPress={() => setCat(ch.id)} />
            ))}
          </ScrollView>
        ) : null}
      </LargeTitleHeader>

      {loading ? (
        <View style={s.skeleton} accessible accessibilityLabel={bn ? 'লোড হচ্ছে' : 'Loading'}>
          {[0, 1, 2, 3, 4, 5].map(i => <BookCardSkeleton key={i} width={cardW} />)}
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={visible}
          keyExtractor={c => c.userId}
          numColumns={2}
          columnWrapperStyle={s.pair}
          contentContainerStyle={[s.list, { paddingBottom: 24 + tabBarSpace }]}
          contentInsetAdjustmentBehavior="automatic"
          renderItem={renderCard}
          onEndReached={() => setShown(n => (n < cards.length ? n + PAGE : n))}
          onEndReachedThreshold={0.6}
          initialNumToRender={6}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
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
            ) : searching ? (
              <EmptyState
                icon={<Search size={34} color={colors.textSecondary} />}
                title={bn ? 'কাউকে পাওয়া গেল না' : 'No one found'}
                body={bn ? `“${query.trim()}” দিয়ে কেউ নেই। অন্য নাম বা কাজ লিখে দেখো।` : `Nothing matches “${query.trim()}”. Try another name or skill.`}
                action={<Button variant="secondary" title={bn ? 'সবাইকে দেখাও' : 'Show everyone'} onPress={() => { setQuery(''); setCat(ALL); }} />}
              />
            ) : (
              <EmptyState
                icon={<Users size={34} color={colors.textSecondary} />}
                title={bn ? 'এখনো কেউ নেই' : 'No one here yet'}
                body={bn ? 'শীঘ্রই প্রিমিয়াম প্রোফাইল আসছে।' : 'Premium profiles will show up here soon.'}
              />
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
  list: { paddingTop: 6, paddingBottom: 24, flexGrow: 1, gap: GAP },
  pair: { paddingHorizontal: SIDE, gap: GAP },
  skeleton: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: SIDE, paddingTop: 6 },
});

export default BookingScreen;

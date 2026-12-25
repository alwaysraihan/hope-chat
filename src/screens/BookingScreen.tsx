/**
 * Booking tab: your next call, the two things you can book (a call, a Hope Wish),
 * then everyone, two cards per row, by 24/7 and the admin's categories. A card opens the
 * person's details (BookingPerson); its round button goes straight to booking.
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
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { createMMKV } from 'react-native-mmkv';
import { CalendarCheck, Search, Users, type LucideIcon } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Chip, CountBadge, EmptyState, ErrorState, IconButton, LargeTitleHeader, SearchField, type } from '../ui';
import { BookCard, BookCardSkeleton } from '../components/booking/browse/BookCard';
import { ALL, ANYTIME, CALL, PAGE, WISH, browseCards, nextCall, roleOf } from '../components/booking/browse/browseList';
import { AnytimeIcon, categoryIcon } from '../components/booking/browse/categoryIcon';
import { NextBookingBar } from '../components/booking/browse/NextBookingBar';
import { ServiceTile } from '../components/booking/browse/ServiceTile';
import type { Service } from '../components/booking/browse/serviceColors';
import { fmtDay, fmtTime } from '../components/booking/caller/format';
import { useLanguage } from '../context/LanguageContext';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import {
  fetchMyBookings,
  fetchPremiumDirectory,
  isBookingActive,
  type CallBooking,
  type PremiumCard,
  type PremiumDirectory,
} from '../services/premiumCallService';
import { currencyForCountry, shortPriceFromUSD } from '../utils/currency';

const kv = createMMKV({ id: 'hopechat-premium-directory-v1' });
function readCached(): PremiumDirectory | null {
  try {
    const raw = kv.getString('dir');
    return raw ? (JSON.parse(raw) as PremiumDirectory) : null;
  } catch {
    return null;
  }
}

/** The phone's own Bangla formatting can still return 0-9. */
const bnDigits = (n: number | string) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);

const GAP = 14;
const ROW_GAP = 22;
const SIDE = 16;

const BookingScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const colors = useColors();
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
  const [bookings, setBookings] = useState<CallBooking[]>([]);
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
        setBookings([...a, ...b]),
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
  const onBook = useCallback(
    (id: string, service: Service) => {
      const c = dir?.profiles[id];
      if (c) navigation.navigate(service === 'wish' ? 'HopeWish' : 'BookCall', { targetUserId: c.userId, targetName: c.name, targetAvatar: c.image });
    },
    [dir, navigation],
  );

  const chips = useMemo<{ id: number; label: string; icon?: LucideIcon | null }[]>(() => {
    const all = Object.values(dir?.profiles ?? {});
    return [
      { id: ALL, label: bn ? 'সব' : 'All' },
      ...(all.some(c => c.anytime && c.fromPrice != null) ? [{ id: ANYTIME, label: bn ? '২৪/৭' : '24/7', icon: AnytimeIcon }] : []),
      ...(dir?.categories ?? [])
        .filter(c => c.members.length > 0)
        .map(c => ({ id: c.id, label: bn && c.nameBn ? c.nameBn : c.name, icon: categoryIcon(c.name) })),
    ];
  }, [dir, bn]);

  const searching = query.trim().length > 0;

  const renderCard = useCallback(
    ({ item }: { item: PremiumCard }) => {
      const service: Service = cat === WISH || item.fromPrice == null ? 'wish' : 'call';
      const usd = service === 'wish' ? item.hopeWishPrice : item.fromPrice;
      const price = usd != null ? shortPriceFromUSD(usd, currency) : '';
      const from = service === 'wish' ? null : bn ? 'শুরু' : 'from';
      const callWord = bn ? 'কল' : 'Call';
      const line = roleOf(dir, item, bn) ?? [item.fromPrice != null && callWord, item.hopeWishPrice != null && 'Hope Wish'].filter(Boolean).join(' · ');
      const anytime = item.anytime && item.fromPrice != null && cat !== ANYTIME && cat !== WISH;
      // Styled letters (𝐋𝐈𝐎𝐍𝐒) break the look of the list and are unreadable to screen readers.
      const name = item.name.normalize('NFKC');
      return (
        <BookCard
          id={item.userId}
          name={name}
          uri={item.image}
          verified={item.verified}
          line={line}
          anytime={anytime ? (bn ? '২৪/৭' : '24/7') : null}
          price={price}
          fromWord={from}
          service={service}
          actionLabel={`${service === 'wish' ? 'Hope Wish' : callWord}, ${name}`}
          width={cardW}
          label={[name, line, anytime ? (bn ? '২৪/৭ বুক করা যায়' : 'Available 24/7') : '', `${from ? `${from} ` : ''}${price}`].filter(Boolean).join('. ')}
          onOpen={onOpen}
          onBook={onBook}
        />
      );
    },
    [cat, currency, bn, dir, cardW, onOpen, onBook],
  );

  const next = useMemo(() => nextCall(bookings), [bookings]);
  const activeBookings = useMemo(() => bookings.filter(b => isBookingActive(b)).length, [bookings]);

  const services = useMemo(() => {
    const all = browseCards(dir, ALL, '').filter(c => c.userId !== myId);
    if (!all.some(c => c.fromPrice != null) || !all.some(c => c.hopeWishPrice != null)) return [];
    return [
      { id: CALL, service: 'call' as Service, title: bn ? 'কল' : 'Call', sub: bn ? 'অডিও বা ভিডিও' : 'Audio or video' },
      { id: WISH, service: 'wish' as Service, title: 'Hope Wish', sub: bn ? 'তোমার জন্য ভিডিও' : 'A video for you' },
    ];
  }, [dir, myId, bn]);

  const heading = searching
    ? bn ? 'ফলাফল' : 'Results'
    : cat === ALL ? (bn ? 'সবাই' : 'Everyone')
    : services.find(x => x.id === cat)?.title ?? (cat === ANYTIME ? (bn ? '২৪/৭ বুক করা যায়' : 'Available 24/7') : chips.find(x => x.id === cat)?.label ?? '');

  const top = (
    <View style={s.top}>
      {!searching && cat === ALL && next ? (() => {
        const mine = next.callerId === myId;
        const peer = mine ? next.callee : next.caller;
        const d = new Date(next.scheduledAt);
        return (
          <NextBookingBar
            name={peer?.name || dir?.profiles[mine ? next.calleeId : next.callerId]?.name || (bn ? 'Hopenity ব্যবহারকারী' : 'Hopenity user')}
            uri={peer?.avatarUrl || dir?.profiles[mine ? next.calleeId : next.callerId]?.image}
            title={next.status === 'PENDING' ? (bn ? 'নিশ্চিতের অপেক্ষায়' : 'Waiting to be confirmed') : bn ? 'তোমার পরের কল' : 'Your next call'}
            when={bn ? bnDigits(d.toLocaleString('bn-BD', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) : `${fmtDay(d)}, ${fmtTime(d)}`}
            onPress={() => navigation.navigate('MyBookings')}
          />
        );
      })() : null}
      {!searching && services.length > 0 && (cat === ALL || cat === CALL || cat === WISH) ? (
        <View style={s.tiles}>
          {services.map(x => (
            <ServiceTile key={x.id} {...x} active={cat === x.id} onPress={() => setCat(cat === x.id ? ALL : x.id)} />
          ))}
        </View>
      ) : null}
      {cards.length > 0 ? (
        <View style={s.heading}>
          <Text style={[type.title, { color: colors.textPrimary }]} accessibilityRole="header">{heading}</Text>
          <Text style={[s.count, { color: colors.textSecondary }]}>{bn ? bnDigits(cards.length) : cards.length}</Text>
        </View>
      ) : null}
    </View>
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
              <Chip key={ch.id} label={ch.label} icon={ch.icon} active={ch.id === cat} onPress={() => setCat(ch.id)} />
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
          contentContainerStyle={s.list}
          contentInsetAdjustmentBehavior="automatic"
          renderItem={renderCard}
          ListHeaderComponent={top}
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
  list: { paddingTop: 6, paddingBottom: 24, flexGrow: 1, gap: ROW_GAP },
  top: { paddingHorizontal: SIDE, gap: 14, marginBottom: 12 - ROW_GAP },
  tiles: { flexDirection: 'row', gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 8 },
  count: { fontSize: 15, fontWeight: '600' },
  pair: { paddingHorizontal: SIDE, gap: GAP },
  skeleton: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: ROW_GAP, paddingHorizontal: SIDE, paddingTop: 6 },
});

export default BookingScreen;

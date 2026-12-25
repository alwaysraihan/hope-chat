/**
 * Booking tab: your next call, a few people to swipe through with their covers, then
 * everyone else, two cards per row. Chips narrow it to one of the admin's categories. A card opens the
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
import { CalendarCheck, Search, Users, type LucideIcon } from 'lucide-react-native';
import { ChatPaletteProvider, useAppTheme } from '../context/ThemeContext';
import { ScreenBars } from '../ui/ScreenBars';
import { Button, Chip, CountBadge, EmptyState, ErrorState, IconButton, LargeTitleHeader, SearchField, type } from '../ui';
import { BookCard } from '../components/booking/browse/BookCard';
import { ALL, PAGE, WISH, browseCards, nextCall, roleOf } from '../components/booking/browse/browseList';
import { categoryIcon } from '../components/booking/browse/categoryIcon';
import { NextBookingBar } from '../components/booking/browse/NextBookingBar';
import { BookSkeleton, ChipsSkeleton } from '../components/booking/browse/BookSkeleton';
import { SLIDES, loadDirectory, savedDirectory } from '../components/booking/browse/directoryCache';
import { CategoryEmpty } from '../components/booking/browse/CategoryEmpty';
import { CoverGlow, CoverSlides, ON_COVER } from '../components/booking/browse/CoverSlides';
import type { Service } from '../components/booking/browse/serviceColors';
import { fmtDay, fmtTime } from '../components/booking/caller/format';
import SwipeRail from '../components/tabs/SwipeRail';
import { useLanguage } from '../context/LanguageContext';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import {
  fetchMyBookings,
  isBookingActive,
  type CallBooking,
  type PremiumCard,
  type PremiumDirectory,
} from '../services/premiumCallService';
import { currencyForCountry, shortPriceFromUSD } from '../utils/currency';
import { useTabBarSpace } from '../components/CustomTabBar';

/** The phone's own Bangla formatting can still return 0-9. */
const bnDigits = (n: number | string) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);

const GAP = 14;
const ROW_GAP = 22;
const SIDE = 16;
/** How far down the slides' colour reaches before it has faded into the page. */
const GLOW = 540;

const BookingScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { colors, isDark } = useAppTheme();
  const tabBarSpace = useTabBarSpace();
  const { lang } = useLanguage();
  const bn = lang === 'bn';
  const { width } = useWindowDimensions();
  const cardW = Math.floor((width - SIDE * 2 - GAP) / 2);
  const listRef = useRef<FlatList<PremiumCard>>(null);
  const chipsRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const myId = profile?.userId;
  const currency = useMemo(() => currencyForCountry(profile?.country), [profile?.country]);

  const [dir, setDir] = useState<PremiumDirectory | null>(savedDirectory);
  const [loading, setLoading] = useState(dir == null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [cat, setCat] = useState<number>(ALL);
  const [bookings, setBookings] = useState<CallBooking[]>([]);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [focused, setFocused] = useState<string | null>(null);
  // The slides are in view: the header wears the cover's colours.
  const [atTop, setAtTop] = useState(true);

  const load = useCallback(async () => {
    const d = await loadDirectory();
    setLoadFailed(!d);
    if (d) setDir(d);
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
  const everyone = useMemo(() => browseCards(dir, ALL, '').filter(c => c.userId !== myId), [dir, myId]);
  // The first few (the admin's own order) are the slides on top; the grid carries on after them.
  const featured = useMemo(
    () => (cat === ALL && !query.trim() && everyone.length >= SLIDES + 4 ? everyone.slice(0, SLIDES) : []),
    [cat, query, everyone],
  );
  const cards = useMemo(
    () => (featured.length ? everyone.slice(SLIDES) : browseCards(dir, cat, query).filter(c => c.userId !== myId)),
    [featured, everyone, dir, cat, query, myId],
  );
  const visible = useMemo(() => cards.slice(0, shown), [cards, shown]);

  // A new chip or search starts again from the top.
  useEffect(() => {
    setShown(PAGE);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    if (cat === ALL) chipsRef.current?.scrollTo({ x: 0, animated: true });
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
    return [
      { id: ALL, label: bn ? 'সব' : 'All' },
      // Off for now (needs Phone and Gift from lucide-react-native, and CALL from browseList):
      // ...(everyone.some(c => c.fromPrice != null) ? [{ id: CALL, label: bn ? 'কল' : 'Call', icon: Phone }] : []),
      // ...(everyone.some(c => c.hopeWishPrice != null) ? [{ id: WISH, label: 'Hope Wish', icon: Gift }] : []),
      // Every category shows; the ones with people come first, each group in the admin's order.
      ...[...(dir?.categories ?? [])]
        .sort((a, b) => Number(b.members.length > 0) - Number(a.members.length > 0))
        .map(c => ({ id: c.id, label: bn && c.nameBn ? c.nameBn : c.name, icon: categoryIcon(c.name) })),
    ];
  }, [dir, bn]);

  const chip = chips.find(x => x.id === cat);
  const searching = query.trim().length > 0;

  /** What a card or slide says about someone, for the chip in use. */
  const describe = useCallback(
    (item: PremiumCard) => {
      const service: Service = cat === WISH || item.fromPrice == null ? 'wish' : 'call';
      const usd = service === 'wish' ? item.hopeWishPrice : item.fromPrice;
      const price = usd != null ? shortPriceFromUSD(usd, currency) : '';
      const fromWord = service === 'wish' ? null : bn ? 'শুরু' : 'from';
      const callWord = bn ? 'কল' : 'Call';
      const line = roleOf(dir, item, bn) ?? [item.fromPrice != null && callWord, item.hopeWishPrice != null && 'Hope Wish'].filter(Boolean).join(' · ');
      const anytime = item.anytime && service === 'call';
      // Styled letters (𝐋𝐈𝐎𝐍𝐒) break the look of the list and are unreadable to screen readers.
      const name = item.name.normalize('NFKC');
      return {
        id: item.userId,
        name,
        uri: item.image,
        verified: item.verified,
        line,
        price,
        fromWord,
        service,
        anytime: anytime ? (bn ? '২৪/৭' : '24/7') : null,
        actionLabel: `${service === 'wish' ? 'Hope Wish' : callWord}, ${name}`,
        label: [name, line, anytime ? (bn ? '২৪/৭ বুক করা যায়' : 'Available 24/7') : '', `${fromWord ? `${fromWord} ` : ''}${price}`].filter(Boolean).join('. '),
      };
    },
    [cat, currency, bn, dir],
  );

  const renderCard = useCallback(
    ({ item }: { item: PremiumCard }) => <BookCard {...describe(item)} width={cardW} onOpen={onOpen} onBook={onBook} />,
    [describe, cardW, onOpen, onBook],
  );

  const slides = useMemo(
    // The admin's first person goes second: the slides open there, with a neighbour on both sides.
    () => (featured.length > 1 ? [featured[1], featured[0], ...featured.slice(2)] : featured).map(x => {
      const d = describe(x);
      return { ...d, action: d.service === 'wish' ? 'Hope Wish' : bn ? 'বুক করো' : 'Book' };
    }),
    [featured, describe, bn],
  );

  const next = useMemo(() => nextCall(bookings), [bookings]);
  const activeBookings = useMemo(() => bookings.filter(b => isBookingActive(b)).length, [bookings]);

  const heading = searching
    ? bn ? 'ফলাফল' : 'Results'
    : cat === ALL ? (featured.length ? (bn ? 'আরও মানুষ' : 'More people') : bn ? 'সবাই' : 'Everyone')
    : chip?.label ?? '';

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
      {slides.length > 0 ? <CoverSlides slides={slides} width={width} side={SIDE} onFocus={setFocused} onOpen={onOpen} onBook={onBook} /> : null}
      {cards.length > 0 ? (
        <View style={s.heading}>
          <Text style={[type.title, { color: colors.textPrimary }]} accessibilityRole="header">{heading}</Text>
          <Text style={[s.count, { color: colors.textSecondary }]}>{bn ? bnDigits(cards.length) : cards.length}</Text>
        </View>
      ) : null}
    </View>
  );

  const onCover = slides.length > 0 && atTop;
  const head = onCover ? ON_COVER : colors;

  return (
    <View style={[s.root, { backgroundColor: colors.white }]}>
      {slides.length > 0 ? <CoverGlow userId={slides.some(x => x.id === focused) ? focused! : (slides[1] ?? slides[0]).id} on={atTop} height={GLOW} /> : null}
      {onCover && !isDark ? <ScreenBars icons="light" /> : null}
      <ChatPaletteProvider colors={head} isDark={isDark || onCover} overPicture={false}>
      <LargeTitleHeader
        style={slides.length > 0 ? s.clear : undefined}
        title={lang === 'bn' ? 'বুকিং' : 'Book'}
        right={
          <View>
            <IconButton
              onPress={() => navigation.navigate('MyBookings')}
              label={`My bookings${activeBookings ? `, ${activeBookings} active` : ''}`}
              icon={<CalendarCheck size={22} color={head.textPrimary} />}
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
        {loading ? <ChipsSkeleton /> : chips.length > 1 ? (
          <SwipeRail>
          <ScrollView ref={chipsRef} horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            {chips.map(ch => (
              <Chip key={ch.id} label={ch.label} icon={ch.icon} active={ch.id === cat} onPress={() => setCat(ch.id)} />
            ))}
          </ScrollView>
          </SwipeRail>
        ) : null}
      </LargeTitleHeader>
      </ChatPaletteProvider>

      {loading ? (
        <BookSkeleton width={width} side={SIDE} gap={GAP} cardWidth={cardW} label={bn ? 'লোড হচ্ছে' : 'Loading'} />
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
          ListHeaderComponent={top}
          onEndReached={() => setShown(n => (n < cards.length ? n + PAGE : n))}
          onEndReachedThreshold={0.6}
          initialNumToRender={6}
          windowSize={7}
          onScroll={e => setAtTop(e.nativeEvent.contentOffset.y < 90)}
          scrollEventThrottle={16}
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
            ) : cat > 0 ? (
              <CategoryEmpty icon={chip?.icon} name={chip?.label ?? ''} bn={bn} onAll={() => setCat(ALL)} />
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
  clear: { backgroundColor: 'transparent' },
  chips: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
  list: { paddingTop: 6, paddingBottom: 24, flexGrow: 1, gap: ROW_GAP },
  top: { paddingHorizontal: SIDE, gap: 14, marginBottom: 12 - ROW_GAP },
  heading: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 8 },
  count: { fontSize: 15, fontWeight: '600' },
  pair: { paddingHorizontal: SIDE, gap: GAP },
});

export default BookingScreen;

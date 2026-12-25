/**
 * Someone you can book, opened from a card on the Booking tab: their Hopenity
 * cover, photo and bio with a way to the full profile, then what they offer and for how much, about, hours, and the rules. The buttons at the bottom
 * open the call booking and Hope Wish. Shows only what the server sends.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import FastImage from '@d11/react-native-fast-image';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Clock, Gift, MapPin, Shield, Star, UserRound, UsersRound, Video } from 'lucide-react-native';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { useAppTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { fetchPublicPerson, fetchUserPremiumProfile, type PremiumCallProfile, type PublicPerson } from '../services/premiumCallService';
import { openHopenityProfile } from '../services/hopenityLinking';
import { convertFromUSD, currencyForCountry } from '../utils/currency';
import VerifiedBadge from '../components/VerifiedBadge';
import { Avatar, Button, ErrorState, radius } from '../ui';
import { callPrices, creatorFacts, hoursByDay, shortCount } from '../components/booking/browse/personDetails';

const bnDigits = (n: number | string) => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[Number(d)]);

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'BookingPerson'>;

export default function BookingPersonScreen({ navigation, route }: Props) {
  const { userId, name, image, verified, role, username } = route.params;
  const { colors: c, isDark } = useAppTheme();
  const bn = useLanguage().lang === 'bn';
  const L = (en: string, b: string) => (bn ? b : en);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const me = useAppSelector(selectHopenityProfile);
  const cur = useMemo(() => currencyForCountry(me?.country), [me?.country]);
  const money = (usd: number) => convertFromUSD(usd, cur).display;

  const token = useAppSelector(selectAuthToken);

  const [person, setPerson] = useState<PublicPerson | null | undefined>(undefined);
  const [p, setP] = useState<PremiumCallProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [coverFailed, setCoverFailed] = useState(false);
  const [past, setPast] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    fetchPublicPerson(userId, token).then(setPerson).catch(() => setPerson(null));
    setP(await fetchUserPremiumProfile(userId));
    setLoading(false);
  }, [userId, token]);
  useEffect(() => {
    load().catch(() => setLoading(false));
  }, [load]);

  const prices = useMemo(() => callPrices(p), [p]);
  const hours = useMemo(() => hoursByDay(p, bn), [p, bn]);
  const facts = useMemo(() => creatorFacts(p), [p]);
  const wish = p?.isEnabled && p.hopeWishPrice ? p.hopeWishPrice : null;
  const callable = !!p?.isEnabled && prices.length > 0 && (p.anytime || hours.length > 0);
  const target = { targetUserId: userId, targetName: name, targetAvatar: image };

  const cover = Math.min(width * 0.44, 260) + insets.top;
  const openProfile = () => { openHopenityProfile(username || userId).catch(() => undefined); };
  const bio = person?.bio || p?.bio?.trim() || '';
  const about = p?.bio?.trim() && p.bio.trim() !== bio ? p.bio.trim() : '';
  const card = [s.card, { backgroundColor: c.cardBg }];
  const heading = (t: string) => <Text style={[s.heading, { color: c.textSecondary }]} accessibilityRole="header">{t}</Text>;
  const fact = (icon: React.ReactNode, text: string) => (
    <View key={text} style={s.fact}>
      {icon}
      <Text style={[s.factText, { color: c.textPrimary }]}>{text}</Text>
    </View>
  );

  return (
    <View style={[s.root, { backgroundColor: c.surface }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={e => setPast(e.nativeEvent.contentOffset.y > cover + 40 - insets.top)}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
      >
        <View style={{ height: cover, backgroundColor: c.surface2 }}>
          {person?.cover && !coverFailed ? (
            <FastImage source={{ uri: person.cover }} style={s.fill as any} resizeMode="cover" onError={() => setCoverFailed(true)} />
          ) : person !== undefined ? (
            <LinearGradient colors={['#7C5CFF', c.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.fill} />
          ) : null}
          <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent']} style={[s.shade, { height: insets.top + 50 }]} />
        </View>
        <View style={s.who}>
          <Pressable
            onPress={openProfile}
            accessibilityRole="button"
            accessibilityLabel={L(`${name}, see profile`, `${name}, প্রোফাইল দেখো`)}
            style={[s.photo, { backgroundColor: c.surface }]}
          >
            <Avatar uri={image} name={name} size={104} />
          </Pressable>
          <View style={s.nameRow}>
            <Text style={[s.name, { color: c.textPrimary }]} numberOfLines={2} accessibilityRole="header">{name}</Text>
            {verified ? <VerifiedBadge size={20} /> : null}
          </View>
          {role ? <Text style={[s.role, { color: c.textSecondary }]} numberOfLines={2}>{role}</Text> : null}
          {bio ? <Text style={[s.bio, { color: c.textPrimary }]} numberOfLines={3}>{bio}</Text> : null}
          {person?.followers || person?.location ? (
            <View style={s.meta}>
              {person.followers ? (
                <View style={s.metaItem}>
                  <UsersRound size={15} color={c.textSecondary} />
                  <Text style={[s.sub, { color: c.textSecondary }]}>
                    {L(`${shortCount(person.followers)} ${person.followers === 1 ? 'follower' : 'followers'}`, `${bnDigits(shortCount(person.followers))} ফলোয়ার`)}
                  </Text>
                </View>
              ) : null}
              {person.location ? (
                <View style={[s.metaItem, s.shrink]}>
                  <MapPin size={15} color={c.textSecondary} />
                  <Text style={[s.sub, s.shrink, { color: c.textSecondary }]} numberOfLines={1}>{person.location}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <Pressable
            onPress={openProfile}
            accessibilityRole="button"
            accessibilityHint={L('Opens Hopenity', 'Hopenity খুলবে')}
            hitSlop={4}
            style={({ pressed }) => [s.see, { backgroundColor: isDark ? c.surface2 : c.cardBg, opacity: pressed ? 0.6 : 1 }]}
          >
            <UserRound size={17} color={c.primary} strokeWidth={2.3} />
            <Text style={[s.seeText, { color: c.textPrimary }]}>{L('See profile', 'প্রোফাইল দেখো')}</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator style={s.loading} color={c.primary} />
        ) : !p ? (
          <ErrorState onRetry={() => { load().catch(() => setLoading(false)); }} />
        ) : (
          <View style={s.body}>
            {facts.paused || !p.isEnabled || (!callable && !wish) ? (
              <View style={[card, s.pad]}>
                <Text style={[s.title, { color: c.textPrimary }]}>{L('Not taking bookings right now', 'এখন বুকিং নিচ্ছে না')}</Text>
                <Text style={[s.sub, { color: c.textSecondary }]}>{L('Check again later.', 'পরে আবার দেখো।')}</Text>
              </View>
            ) : null}

            {facts.rating || facts.calls || callable ? (
              <View style={[card, s.pad, s.facts]}>
                {facts.rating ? fact(<Star size={17} color="#FF9F0A" fill="#FF9F0A" />, `${facts.rating.toFixed(1)}${facts.ratings ? ` (${facts.ratings})` : ''}`) : null}
                {facts.calls ? fact(<Video size={17} color={c.textSecondary} />, L(`${facts.calls} ${facts.calls === 1 ? 'call' : 'calls'} done`, `${bnDigits(facts.calls)}টি কল হয়েছে`)) : null}
                {callable
                  ? fact(<Clock size={17} color={c.textSecondary} />, facts.autoConfirm ? L('Confirmed straight away', 'সাথে সাথে নিশ্চিত') : L(`Answers within ${facts.confirmHours} hours`, `${bnDigits(facts.confirmHours)} ঘণ্টার মধ্যে উত্তর`))
                  : null}
              </View>
            ) : null}

            {callable ? (
              <>
                {heading(L('Audio or video call', 'অডিও বা ভিডিও কল'))}
                <View style={s.tiles}>
                  {prices.map(x => (
                    <View key={x.minutes} style={[card, s.tile]} accessible accessibilityLabel={`${x.minutes} minutes, ${money(x.usd)}`}>
                      <Text style={[s.sub, { color: c.textSecondary }]}>{L(`${x.minutes} min`, `${bnDigits(x.minutes)} মিনিট`)}</Text>
                      <Text style={[s.price, { color: c.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>{money(x.usd)}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            {wish ? (
              <>
                {heading('Hope Wish')}
                <View style={[card, s.pad, s.row]}>
                  <View style={[s.icon, { backgroundColor: c.primary + (isDark ? '33' : '1F') }]}>
                    <Gift size={20} color={c.primary} />
                  </View>
                  <Text style={[s.sub, s.flex, { color: c.textSecondary }]}>{L('A video made just for you or someone you love', 'তোমার বা প্রিয় কারও জন্য বানানো ভিডিও')}</Text>
                  <Text style={[s.price, { color: c.textPrimary }]}>{money(wish)}</Text>
                </View>
              </>
            ) : null}

            {about || p.expertise?.length > 1 ? (
              <>
                {heading(L('About', 'পরিচিতি'))}
                <View style={[card, s.pad, s.gap]}>
                  {about ? <Text style={[s.about, { color: c.textPrimary }]}>{about}</Text> : null}
                  {p.expertise?.length > 1 ? (
                    <View style={s.tags}>
                      {p.expertise.map(e => (
                        <View key={e} style={[s.tag, { backgroundColor: c.surface2 }]}>
                          <Text style={[s.tagText, { color: c.textPrimary }]}>{e}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              </>
            ) : null}

            {callable ? (
              <>
                {heading(L('Hours', 'সময়'))}
                <View style={[card, s.pad, s.gap]}>
                  {p.anytime ? (
                    <View style={s.row}>
                      <View style={[s.dot, { backgroundColor: c.success }]} />
                      <Text style={[s.about, { color: c.textPrimary }]}>{L('Available 24/7', '২৪/৭ বুক করা যায়')}</Text>
                    </View>
                  ) : (
                    hours.map(h => (
                      <View key={h.day} style={s.hours}>
                        <Text style={[s.about, { color: c.textPrimary }]}>{h.day}</Text>
                        <Text style={[s.about, s.right, { color: c.textSecondary }]}>{h.times.join('\n')}</Text>
                      </View>
                    ))
                  )}
                  <Text style={[s.sub, { color: c.textSecondary }]}>{L('Pick your exact time in the next step.', 'পরের ধাপে সঠিক সময় বেছে নেবে।')}</Text>
                </View>

                {heading(L('Good to know', 'জেনে রাখো'))}
                <View style={[card, s.pad, s.row, s.top]}>
                  <Shield size={18} color={c.success} />
                  <Text style={[s.about, s.flex, { color: c.textPrimary }]}>
                    {L(
                      `Full refund if you cancel ${facts.refundHours} ${facts.refundHours === 1 ? 'hour' : 'hours'} or more before the call, or if they don’t join.`,
                      `কলের ${bnDigits(facts.refundHours)} ঘণ্টা বা তার আগে বাতিল করলে, বা সে না এলে পুরো টাকা ফেরত।`,
                    )}
                  </Text>
                </View>
              </>
            ) : null}
          </View>
        )}
      </ScrollView>

      {past ? (
        <View style={[s.top2, { paddingTop: insets.top, backgroundColor: c.surface, borderBottomColor: c.hairline }]}>
          <Text style={[s.topName, { color: c.textPrimary }]} numberOfLines={1}>{name}</Text>
        </View>
      ) : null}

      <Pressable
        onPress={() => navigation.goBack()}
        accessibilityRole="button"
        accessibilityLabel={L('Back', 'ফিরে যাও')}
        hitSlop={4}
        style={[s.back, { top: insets.top + 6 }, past && s.plain]}
      >
        <ChevronLeft size={24} color={past ? c.textPrimary : '#fff'} />
      </Pressable>

      {!facts.paused && (callable || wish) ? (
        <View style={[s.bar, { paddingBottom: insets.bottom + 10, backgroundColor: c.cardBg, borderTopColor: c.hairline }]}>
          {wish ? (
            <View style={s.flex}>
              <Button
                title="Hope Wish"
                variant={callable ? 'secondary' : 'primary'}
                onPress={() => navigation.navigate('HopeWish', target)}
              />
            </View>
          ) : null}
          {callable ? (
            <View style={s.main}>
              <Button title={L('Book a call', 'কল বুক করো')} onPress={() => navigation.navigate('BookCall', target)} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  main: { flex: 1.4 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  shade: { position: 'absolute', left: 0, right: 0, top: 0 },
  shrink: { flexShrink: 1 },
  who: { alignItems: 'center', paddingHorizontal: 24, marginTop: -58 },
  photo: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  name: { fontSize: 23, fontWeight: '800', letterSpacing: -0.4, flexShrink: 1, textAlign: 'center' },
  role: { fontSize: 14.5, fontWeight: '600', marginTop: 2, textAlign: 'center' },
  bio: { fontSize: 15, lineHeight: 21, marginTop: 8, textAlign: 'center' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 4, marginTop: 8 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  see: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 40, borderRadius: 20, paddingHorizontal: 18, marginTop: 14 },
  seeText: { fontSize: 14.5, fontWeight: '700' },
  loading: { marginTop: 48 },
  body: { padding: 14 },
  card: { borderRadius: radius.card },
  pad: { padding: 14 },
  gap: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  top: { alignItems: 'flex-start' },
  heading: { fontSize: 13, fontWeight: '600', paddingHorizontal: 14, paddingTop: 18, paddingBottom: 8 },
  title: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 13.5, lineHeight: 19 },
  about: { fontSize: 15, lineHeight: 21 },
  right: { textAlign: 'right' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: 18 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  factText: { fontSize: 14, fontWeight: '600' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '40%', paddingVertical: 12, paddingHorizontal: 14 },
  price: { fontSize: 17, fontWeight: '800' },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  tagText: { fontSize: 13, fontWeight: '600' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  hours: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  back: { position: 'absolute', left: 14, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  plain: { backgroundColor: 'transparent' },
  top2: { position: 'absolute', top: 0, left: 0, right: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  topName: { height: 56, lineHeight: 56, textAlign: 'center', fontSize: 17, fontWeight: '700', paddingHorizontal: 64 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
});

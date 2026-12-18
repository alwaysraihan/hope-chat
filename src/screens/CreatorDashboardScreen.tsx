import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bell, CalendarClock, Settings, ShieldCheck, Video, Wallet } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, EmptyState, Group, NavHeader, Row, SectionLabel, radius } from '../ui';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { fetchMyBookings, type CallBooking } from '../services/premiumCallService';
import { currencyForCountry, convertFromUSD } from '../utils/currency';
import { getBookingRules, getHandledForYou, type BookingRules, type HandledItem } from '../services/v2/bookingCreator';
import { BkSlot, EmptyCard, Kpi, NeedsYouRow, addDays, callsOn, needsYou, tile, totals } from '../components/booking/creator';
import type { RootStackNavigatorParamList } from '../types/navigators';

type Nav = NativeStackNavigationProp<RootStackNavigatorParamList>;

const ICONS: Record<HandledItem['icon'], LucideIcon> = { bell: Bell, calendar: CalendarClock, shield: ShieldCheck, wallet: Wallet };
const fmtTime = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtDay = (d: Date) => d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
const fmtWhen = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** HopeChat 2.0 `bkmanager`: today's schedule first, then what needs you; totals are small and underneath. */
export default function CreatorDashboardScreen() {
  const c = useColors();
  const nav = useNavigation<Nav>();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const currency = currencyForCountry(profile?.country);
  const money = (usd: number) => convertFromUSD(usd, currency).display;

  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [bookings, setBookings] = useState<CallBooking[]>([]);
  const [handled, setHandled] = useState<HandledItem[]>([]);
  const [rules, setRules] = useState<BookingRules | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [b, h, r] = await Promise.all([
        token ? fetchMyBookings('callee', token) : Promise.resolve([] as CallBooking[]),
        getHandledForYou(),
        getBookingRules(),
      ]);
      setBookings(b);
      setHandled(h);
      setRules(r);
    } catch {
      setFailed(true);
    }
    setLoading(false);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const view = useMemo(() => {
    const now = new Date();
    return { today: callsOn(bookings, now), tomorrow: callsOn(bookings, addDays(now, 1)), pending: needsYou(bookings), sums: totals(bookings) };
  }, [bookings]);

  const slotRows = (list: CallBooking[]) =>
    list.flatMap((b, i) => {
      const start = new Date(b.scheduledAt);
      const end = new Date(+start + b.durationMinutes * 60000);
      const now = Date.now();
      const live = b.status === 'IN_CALL' || (now >= +start && now < +end);
      const rows = [
        <BkSlot
          key={`b${b.id}`}
          time={fmtTime(start)}
          name={b.isHopeWish ? 'Hope Wish video' : b.callType === 'group' ? 'Group call' : 'Video call'}
          sub={`${b.durationMinutes} min`}
          status={`${b.status === 'COMPLETED' ? 'Completed' : 'Confirmed'}${b.callerNote ? ` · ${b.callerNote}` : ''}`}
          color={b.status === 'COMPLETED' ? c.textTertiary : c.success}
          now={live}
        />,
      ];
      if (rules && rules.breakMinutes > 0 && i < list.length - 1) {
        rows.push(<BkSlot key={`k${b.id}`} time={fmtTime(end)} name="Break" sub={`${rules.breakMinutes} min`} status={`Your rule: ${rules.breakMinutes} min between calls`} color={c.surface2} />);
      }
      return rows;
    });

  const today = new Date();
  const tomorrow = addDays(today, 1);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Bookings" onBack={() => nav.goBack()} />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={c.primary} accessibilityLabel="Loading your bookings" />
      ) : failed ? (
        <EmptyState title="Could not load your bookings" body="Check your connection and try again." action={<Button title="Try again" variant="secondary" onPress={() => void load()} />} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 4, paddingBottom: 40 }}>
          <SectionLabel>{`Today · ${fmtDay(today)}`}</SectionLabel>
          {view.today.length ? (
            <Group style={{ marginBottom: 12 }}>{slotRows(view.today)}</Group>
          ) : (
            <EmptyCard title="No calls today" body="People can book your open hours." />
          )}

          <SectionLabel>{`Tomorrow · ${fmtDay(tomorrow)}`}</SectionLabel>
          {view.tomorrow.length ? (
            <Group style={{ marginBottom: 12 }}>{slotRows(view.tomorrow)}</Group>
          ) : (
            <EmptyCard title="No bookings tomorrow" body="Open times show to callers automatically." />
          )}

          <SectionLabel>Needs you</SectionLabel>
          {view.pending.length ? (
            <Group style={{ marginBottom: 12 }}>
              {view.pending.map(b => (
                <NeedsYouRow
                  key={b.id}
                  name="A caller"
                  line={`${fmtWhen(b.scheduledAt)}${b.callerNote ? ` · ${b.callerNote}` : ''}`}
                  onPress={() => nav.navigate('BookingRequest', { bookingId: b.id })}
                />
              ))}
            </Group>
          ) : (
            <EmptyCard title="Nothing needs you" body="Requests that need your approval show here." />
          )}

          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, marginBottom: 12 }}>
            <Kpi label="This week" value={money(view.sums.weekAmount)} sub={view.sums.weekCalls === 1 ? '1 call' : `${view.sums.weekCalls} calls`} />
            <Kpi label="Paid out soon" value={money(view.sums.soonAmount)} sub="after each call" />
          </View>

          {/* Sample automation counts must never sit beside a real week with no calls. */}
          {handled.length && view.sums.weekCalls > 0 ? (
            <>
              <SectionLabel>Handled for you this week</SectionLabel>
              <Group style={{ marginBottom: 12 }}>
                {handled.map((h, i) => (
                  <Row key={h.key} first={i === 0} {...tile(ICONS[h.icon], h.tone)} title={h.title} subtitle={h.subtitle} chevron={false} />
                ))}
              </Group>
            </>
          ) : null}

          <Group style={{ borderRadius: radius.card }}>
            <Row first {...tile(Settings, '#8E8E99')} title="Booking rules" onPress={() => nav.navigate('BookingRules')} />
            <Row {...tile(Video, '#8E8E99')} title="Prices and weekly hours" onPress={() => nav.navigate('PremiumCallSetup')} />
          </Group>
        </ScrollView>
      )}
    </View>
  );
}

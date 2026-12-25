/**
 * HopeChat 2.0 `bookreschedule`: inside the free window a new time is confirmed
 * on the spot. Only the creator's open slots are offered.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Clock } from 'lucide-react-native';
import { TimeGrid } from '../components/booking/after/TimePicker';
import { NoteLine } from '../components/booking/after/Summary';
import { useBookingTones } from '../components/booking/after/palette';
import { useAppSelector } from '../hooks/redux';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { convertFromUSD, currencyForCountry } from '../utils/currency';
import { useColors } from '../context/ThemeContext';
import { Button, EmptyState, NavHeader } from '../ui';
import type { RootStackNavigatorParamList } from '../types/navigators';
import {
  fetchAvailableSlots,
  fetchUserPremiumProfile,
  type PremiumCallProfile,
} from '../services/premiumCallService';
import { DayStrip, type DayItem } from '../components/booking/caller/parts';
import { fmtDay, fmtTime } from '../components/booking/caller/format';
import { useBooking, usePeerInfo } from '../components/booking/caller/useBooking';
import {
  canChangeFree,
  getCreatorBookingMetaSync,
  rescheduleBooking,
} from '../services/v2/bookingCaller';
import { generateSlots, fmt12 } from './BookCallScreen';
import { getDeviceTimezone, getLocalMidnightAsUTC } from '../utils/timezone';
import { Toast } from '../components/Toast';

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export default function BookingRescheduleScreen() {
  const c = useColors();
  const tone = useBookingTones();
  const prof = useAppSelector(selectHopenityProfile);
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<RootStackNavigatorParamList, 'BookingReschedule'>>();
  const { booking, loading, token } = useBooking(params?.bookingId);
  const peer = usePeerInfo(booking?.calleeId, booking?.callee);
  const [profile, setProfile] = useState<PremiumCallProfile | null>(null);
  const [profileDone, setProfileDone] = useState(false);
  const [existing, setExisting] = useState<{ scheduledAt: string; durationMinutes: number }[]>([]);
  const [dayK, setDayK] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tz = useMemo(() => getDeviceTimezone(), []);
  const meta = useMemo(() => getCreatorBookingMetaSync(booking?.calleeId ?? ''), [booking?.calleeId]);

  useEffect(() => {
    if (booking?.calleeId) fetchUserPremiumProfile(booking.calleeId).then(p => { setProfile(p); setProfileDone(true); });
  }, [booking?.calleeId]);

  const today = useMemo(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }, []);
  const slotsFor = (d: Date, withBookings: boolean): string[] => {
    if (!profile || !booking) return [];
    if (profile.anytime) {
      return Array.from({ length: 13 }, (_, i) => i + 8)
        .filter(h => getLocalMidnightAsUTC(d, tz) + h * 3_600_000 > Date.now())
        .map(h => `${String(h).padStart(2, '0')}:00`);
    }
    return generateSlots(profile, d, booking.durationMinutes, withBookings ? existing.filter(e => new Date(e.scheduledAt).getTime() !== new Date(booking.scheduledAt).getTime()) : [], profile.timezone ?? tz, tz);
  };

  const days: DayItem[] = Array.from({ length: 8 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    return { key: dayKey(d), dow: d.toLocaleDateString('en-US', { weekday: 'short' }), num: d.getDate(), free: slotsFor(d, false).length > 0 };
  });
  const activeDay = dayK ?? days.find(d => d.free)?.key ?? null;
  const activeDate = activeDay ? (() => { const [y, m, d] = activeDay.split('-').map(Number); return new Date(y, m, d); })() : null;

  useEffect(() => {
    if (!booking?.calleeId || !activeDate) return;
    const iso = activeDate.toISOString().slice(0, 10);
    fetchAvailableSlots(booking.calleeId, iso).then(r => r?.existingBookings && setExisting(r.existingBookings));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking?.calleeId, activeDay]);

  // The booking's own time isn't a "new" time; the line above the grid already shows it.
  const slots = (activeDate ? slotsFor(activeDate, true) : []).filter(t => {
    if (!booking || !activeDate) return true;
    const [h, m] = t.split(':').map(Number);
    const d = new Date(activeDate); d.setHours(h, m, 0, 0);
    return d.getTime() !== new Date(booking.scheduledAt).getTime();
  });
  const picked = activeDate && time ? (() => { const d = new Date(activeDate); const [h, m] = time.split(':').map(Number); d.setHours(h, m, 0, 0); return d; })() : null;
  const free = booking ? canChangeFree(booking, meta) : false;
  const first = (peer?.name ?? 'The creator').split(' ')[0];
  const price = booking ? convertFromUSD(booking.totalAmount, currencyForCountry(prof?.country)).display : '';

  const confirm = async () => {
    if (!booking || !token || !picked) return;
    setBusy(true);
    const r = await rescheduleBooking(booking.id, picked.toISOString(), token);
    setBusy(false);
    if (r.ok) {
      Toast.success('Time changed');
      nav.navigate('MyBookings');
    } else Toast.error(r.message ?? 'Could not change the time. Please try again.');
  };

  if (loading) return <View style={{ flex: 1, backgroundColor: c.background, justifyContent: 'center' }}><ActivityIndicator color={c.primary} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <NavHeader title="Change the time" onBack={() => nav.goBack()} />
      {!booking ? (
        <EmptyState title="Booking not found" />
      ) : (
        <>
          <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: insets.bottom + 130 }}>
            <NoteLine
              icon={free ? <Check size={16} color={tone.okFg} strokeWidth={3} /> : <Clock size={16} color={tone.waitFg} />}
              color={free ? tone.okFg : tone.waitFg}
              text={free
                ? 'Free, and confirmed right away. No extra charge.'
                : `The call is less than ${meta.freeChangeHours} hours away, so the time can’t be changed for free. Message ${first} in your chat.`}
            />
            <Text style={{ marginHorizontal: 20, marginBottom: 12, fontSize: 13.5, color: c.textSecondary }}>
              Now: {fmtDay(new Date(booking.scheduledAt))}, {fmtTime(new Date(booking.scheduledAt))} · {price} paid
            </Text>
            <DayStrip days={days} active={activeDay} onPick={k => { setDayK(k); setTime(null); }} />
            {!profileDone ? (
              <ActivityIndicator color={c.primary} />
            ) : slots.length ? (
              <TimeGrid slots={slots.map(t => ({ key: t, label: fmt12(t) }))} active={time} onPick={setTime} bg={c.cardBg} />
            ) : (
              <Text style={{ paddingHorizontal: 20, color: c.textSecondary }}>No open times on this day. Try another day.</Text>
            )}
            <Text style={{ textAlign: 'center', fontSize: 12.5, color: c.textSecondary, marginTop: 14 }}>
              Only {first}’s open times are shown.
            </Text>
          </ScrollView>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 10, backgroundColor: c.glass, borderTopWidth: 0.5, borderTopColor: c.glassBorder }}>
            <Button
              title={picked ? `Move to ${fmtDay(picked)}, ${fmtTime(picked)}` : 'Pick a new time'}
              disabled={!picked || !free}
              loading={busy}
              onPress={confirm}
            />
          </View>
        </>
      )}
    </View>
  );
}

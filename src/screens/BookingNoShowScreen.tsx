/**
 * HopeChat 2.0 `booknoshow`: the creator did not join within the window, so
 * HopeChat ended the booking and refunded the caller on its own.
 */
import React from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Wallet } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, EmptyState, NavHeader } from '../ui';
import { BottomBar, QuietLink } from '../components/booking/after/Buttons';
import { Summary } from '../components/booking/after/Summary';
import { StatusChip } from '../components/booking/after/StatusChip';
import { useBookingTones } from '../components/booking/after/palette';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { convertFromUSD, currencyForCountry } from '../utils/currency';
import { Hero } from '../components/booking/caller/parts';
import { fmtDay, fmtTime } from '../components/booking/caller/format';
import { useBooking, usePeerInfo } from '../components/booking/caller/useBooking';
import { getCreatorBookingMetaSync } from '../services/v2/bookingCaller';

export default function BookingNoShowScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const tone = useBookingTones();
  const { params } = useRoute<RouteProp<RootStackNavigatorParamList, 'BookingNoShow'>>();
  const { booking, loading } = useBooking(params?.bookingId);
  const peer = usePeerInfo(booking?.calleeId, booking?.callee);
  const profile = useAppSelector(selectHopenityProfile);
  const cur = currencyForCountry(profile?.country);

  if (loading) return <View style={{ flex: 1, backgroundColor: c.background, justifyContent: 'center' }}><ActivityIndicator color={c.primary} /></View>;
  if (!booking) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader onBack={() => nav.goBack()} />
        <EmptyState title="Booking not found" />
      </View>
    );
  }
  if (booking.status !== 'NO_SHOW' && booking.status !== 'CANCELLED') {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader onBack={() => nav.goBack()} />
        <EmptyState title="Nothing missed on this booking" body="It hasn’t ended as a no-show." />
      </View>
    );
  }
  const meta = getCreatorBookingMetaSync(booking.calleeId);
  const amount = booking.refundedAmount ?? booking.totalAmount;
  const refunded = convertFromUSD(amount, cur).display;
  const full = amount >= booking.totalAmount;
  // Only claim "back in your balance" once the server has recorded the refund.
  const done = (booking.refundedAmount ?? 0) > 0;
  const first = (peer?.name ?? 'The creator').split(' ')[0];
  const at = new Date(booking.refundedAt ?? new Date(booking.scheduledAt).getTime() + meta.noShowMinutes * 60_000);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader onBack={() => nav.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        <Hero
          icon={<Wallet size={34} color={tone.okFg} />}
          color={c.success}
          title={done ? `${refunded} is back in your balance` : `Your ${refunded} refund is on its way`}
          sub={`${first} didn’t join within ${meta.noShowMinutes} minutes, so the booking ended${done ? ` and you were refunded${full ? ' in full' : ''}` : ''}. Sorry about that.`}
        />
        <View style={{ alignItems: 'center', marginBottom: 14 }}>
          <StatusChip status={booking.status} refunded={done} />
        </View>
        <Summary
          rows={[
            { label: done ? 'Refunded' : 'Refund', value: refunded },
            { label: 'To', value: 'HopeChat balance' },
            { label: 'When', value: done ? `${fmtDay(at)}, ${fmtTime(at)}` : 'Soon' },
          ]}
        />
      </ScrollView>
      <BottomBar bg={c.background}>
        <Button
          title={`Book ${first}’s next free time`}
          onPress={() => nav.replace('BookCall', { targetUserId: booking.calleeId, targetName: peer?.name ?? '', targetAvatar: peer?.avatarUrl ?? null })}
        />
        <QuietLink title="Find someone else" onPress={() => nav.popTo('BottomTab', { screen: 'Booking' })} />
      </BottomBar>
    </View>
  );
}

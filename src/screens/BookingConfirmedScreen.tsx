/**
 * HopeChat 2.0 `booked` / `bookpending`.
 * Confirmed: three plain next-step lines and a way to the booking chat.
 * Pending: status chip, the answer deadline, and the automatic refund if there
 * is no answer.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, EmptyState, NavHeader, SectionLabel } from '../ui';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { convertFromUSD, currencyForCountry } from '../utils/currency';
import { CreatorHead, Hero, KeyValues, StatusChip } from '../components/booking/caller/parts';
import { fmtDay, fmtTime, waitingRoomOpensAt } from '../components/booking/caller/format';
import { useBooking, usePeerInfo } from '../components/booking/caller/useBooking';
import { V2_MOCKS_ENABLED } from '../services/v2/mockFlag';
import { confirmDeadline, getCreatorBookingMeta, getRefundPreview, type CreatorBookingMeta } from '../services/v2/bookingCaller';
import { getOrCreatePeerChatWithInfo } from '../services/chatService';
import { getChatForBooking } from '../services/bookingChatMap';
import { statusWord } from '../components/booking/browse/status';
import { Toast } from '../components/Toast';

export default function BookingConfirmedScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<RootStackNavigatorParamList, 'BookingConfirmed'>>();
  const { booking, loading, token } = useBooking(params?.bookingId);
  const peer = usePeerInfo(booking?.calleeId);
  const profile = useAppSelector(selectHopenityProfile);
  const authToken = useAppSelector(selectAuthToken) ?? token;
  const cur = currencyForCountry(profile?.country);
  const [meta, setMeta] = useState<CreatorBookingMeta | null>(null);
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    if (booking?.calleeId) getCreatorBookingMeta(booking.calleeId).then(setMeta);
  }, [booking?.calleeId]);

  // Only the booking's real status decides what this screen says. Until it is loaded we
  // show neither "booked" nor "waiting".
  const cancelling = booking?.cancelStatus === 'REQUESTED' && (booking.status === 'PENDING' || booking.status === 'CONFIRMED');
  const booked = !cancelling && (booking?.status === 'CONFIRMED' || booking?.status === 'IN_CALL');
  const waiting = !cancelling && booking?.status === 'PENDING';
  const closed = !!booking && !booked && !waiting && !cancelling;
  const when = booking ? new Date(booking.scheduledAt) : null;
  // The time came and went with no answer: say so instead of still "waiting".
  const missed = waiting && !!when && when.getTime() < Date.now();
  const name = peer?.name ?? 'the creator';
  const first = name.split(' ')[0];
  const amount = booking ? convertFromUSD(booking.totalAmount, cur).display : '';
  const refund = booking && meta ? convertFromUSD(booking.totalAmount * getRefundPreview(booking, meta).fraction, cur).display : amount;
  const deadline = booking && meta ? confirmDeadline(booking, meta) : null;
  const whenLine = when ? `${fmtDay(when)}, ${fmtTime(when)}` : '';

  const word = booking ? statusWord(booking, c, cur) : null;

  const openChat = async () => {
    if (!booking || !authToken || opening) return;
    setOpening(true);
    try {
      const info = await getOrCreatePeerChatWithInfo(booking.calleeId, authToken);
      const chatId = getChatForBooking(booking.id) ?? info?.chatId;
      if (!chatId) {
        Toast.error('Could not open the chat. Please try again.');
        return;
      }
      nav.navigate('Inbox', {
        conversationId: chatId,
        displayName: info?.peerName ?? peer?.name,
        avatarUrl: info?.peerAvatarUrl ?? peer?.avatarUrl ?? null,
        bookingId: booking.id,
        messagingEnabled: booking.messagingEnabled,
        isGroupBooking: booking.callType === 'group',
      });
    } finally {
      setOpening(false);
    }
  };

  if (!booking) {
    return (
      <View style={{ flex: 1, backgroundColor: c.surface }}>
        <NavHeader title="Booking" onBack={() => nav.navigate('MyBookings')} />
        {loading ? (
          <ActivityIndicator color={c.primary} style={{ marginTop: 60 }} accessibilityLabel="Loading your booking" />
        ) : (
          <EmptyState title="Couldn’t load this booking" body="Check My bookings for its status." action={<Button title="View my bookings" onPress={() => nav.navigate('MyBookings')} />} />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <NavHeader title={booked ? 'Booked' : waiting || cancelling ? 'Booking request' : 'Booking'} onBack={() => nav.navigate('MyBookings')} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 170 }} showsVerticalScrollIndicator={false}>
        {!booked ? (
          <View style={{ paddingTop: 14 }}>
            <CreatorHead name={peer?.name ?? ''} uri={peer?.avatarUrl} sub={booking ? `Video call · ${booking.durationMinutes} min` : undefined} />
            <View style={{ marginHorizontal: 14, marginBottom: 12, borderRadius: 22, backgroundColor: c.cardBg, padding: 16 }}>
              <StatusChip kind={closed && word && word.kind !== 'busy' ? word.kind : 'wait'} label={cancelling ? 'Cancel requested' : closed && word ? word.label : missed ? 'No answer in time' : 'Waiting for approval'} />
              <Text style={{ fontSize: 20, fontWeight: '800', color: c.textPrimary, marginTop: 12 }}>
                {when ? `${when.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })}, ${fmtTime(when)}` : ''}
              </Text>
              <Text style={{ fontSize: 14.5, color: c.textSecondary, marginTop: 6, lineHeight: 21 }}>
                {/* MOCK(backend): confirmBy + the auto-refund job (backend guide §5). Until
                    they exist, promise neither a deadline nor an automatic refund. */}
                {closed && word
                  ? word.next
                  : cancelling
                  ? `You asked to cancel this call. ${amount} is held until the cancellation is approved. `
                  : missed
                  ? `${first} didn’t accept before the call time, so this call won’t happen. Withdraw the request to ask for your money back, then book a new time. `
                  : V2_MOCKS_ENABLED && deadline
                  ? `${first} has until ${fmtDay(deadline).toLowerCase()}, ${fmtTime(deadline)} to answer. If ${first} doesn’t, your ${amount} comes back automatically. `
                  : `${first} needs to accept before the call. `}
                {missed || closed ? '' : 'You will be told here and by notification.'}
              </Text>
            </View>
          </View>
        ) : (
          <>
            <Hero
              icon={<Check size={36} color={c.success} strokeWidth={2.6} />}
              color={c.success}
              title="You’re booked"
              sub={booking && when ? `${name} · ${whenLine} · ${booking.durationMinutes} min` : undefined}
            />
            <View style={{ alignItems: 'center', marginBottom: 14 }}>
              <StatusChip kind="ok" label="Confirmed" />
            </View>
            <SectionLabel>What happens next</SectionLabel>
            <KeyValues
              rows={[
                ['Reminder', '1 hour before'],
                ['Waiting room opens', when ? fmtTime(waitingRoomOpensAt(when)) : ''],
                ['Where to join', `Your chat with ${first}`],
              ]}
            />
          </>
        )}
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 10, gap: 8, backgroundColor: c.cardBg, borderTopWidth: 0.5, borderTopColor: c.border }}>
        {!booked ? (
          <>
            {/* Keeping the booking is the easy path. Withdrawing stays possible but is a
                quiet link, so it never reads as the main thing to do here. */}
            <Button title="View my bookings" onPress={() => nav.navigate('MyBookings')} />
            {missed || cancelling || closed ? null : <Button variant="secondary" title="Change the request" onPress={() => nav.navigate('BookingReschedule', { bookingId: booking?.id })} />}
            {cancelling || closed ? null : <Pressable
              accessibilityRole="button"
              accessibilityHint="Opens the cancel screen, which shows your refund first"
              onPress={() => nav.navigate('BookingCancel', { bookingId: booking?.id })}
              style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 15, color: c.textSecondary, textDecorationLine: 'underline' }}>Withdraw request</Text>
            </Pressable>}
          </>
        ) : (
          <>
            <Button title={`Open chat with ${first}`} loading={opening} onPress={openChat} />
            <Button variant="plain" title="View my bookings" onPress={() => nav.navigate('MyBookings')} />
          </>
        )}
      </View>
    </View>
  );
}

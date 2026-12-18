/**
 * Booking card in the chat (HopeChat 2.0 `bkchat`).
 *
 * The wire format stays plain multi-line text (see `formatBookingCardMessage`)
 * so web and older clients still render something readable; this renders the
 * parsed payload as one card: title + status chip, when, length and price,
 * then "Change time" and "Join at <time>". Status and time are refreshed from
 * `/premium-calls/bookings`; Join shows only while the room is open.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BookingCardPayload, BookingCardStatus } from '../types/chat';
import { useAppSelector } from '../../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { fetchMyBookings } from '../../services/premiumCallService';
import type { RootStackNavigatorParamList } from '../../types/navigators';
import { useColors } from '../../context/ThemeContext';
import { convertFromUSD, currencyForCountry } from '../../utils/currency';
import { StatusChip } from '../booking/after/StatusChip';
import { chipFor, roomOpensAt, roomState } from '../booking/after/bookingStatus';
import { fmtDay, fmtTime, useNow } from '../booking/caller/format';

type Live = {
  status: BookingCardStatus;
  scheduledAt: string;
  durationMinutes: number;
  refunded: boolean;
  cancelRequested?: boolean;
  role: 'caller' | 'callee';
};

// Live data keyed by bookingId, shared across every card in the session so
// re-mounting a bubble doesn't re-fetch or flash the stale baked-in value.
const liveCache = new Map<number, Live>();

type Props = { booking: BookingCardPayload; isOwn: boolean };

export default function BookingCardBubble({ booking, isOwn }: Props) {
  const c = useColors();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const { width } = useWindowDimensions();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackNavigatorParamList>>();
  const [live, setLive] = useState<Live | null>(liveCache.get(booking.bookingId) ?? null);
  const now = useNow(30_000);

  // The buyer sees it under role=caller, the creator under role=callee; a card
  // can be forwarded into either thread, so try the likelier side first.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      const roles: ('caller' | 'callee')[] = isOwn ? ['caller', 'callee'] : ['callee', 'caller'];
      for (const role of roles) {
        const rows = await fetchMyBookings(role, token);
        const hit = rows.find(b => b.id === booking.bookingId);
        if (hit) {
          const next: Live = {
            status: hit.status,
            scheduledAt: hit.scheduledAt,
            durationMinutes: hit.durationMinutes,
            refunded: (hit.refundedAmount ?? 0) > 0,
            cancelRequested: hit.cancelStatus === 'REQUESTED',
            role,
          };
          liveCache.set(booking.bookingId, next);
          if (!cancelled) setLive(next);
          return;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, booking.bookingId, isOwn]);

  const openBookings = useCallback(() => navigation.navigate('MyBookings'), [navigation]);

  const status = live?.status ?? booking.status;
  const start = live ? new Date(live.scheduledAt).getTime() : NaN;
  const duration = live?.durationMinutes ?? booking.durationMinutes ?? 0;
  const when = live
    ? `${fmtDay(new Date(start))}, ${fmtTime(new Date(start))}`
    : [booking.whenLabel, booking.timeLabel].filter(Boolean).join(', ');
  const price = booking.amount != null ? convertFromUSD(booking.amount, currencyForCountry(profile?.country)).display : null;
  const held = status === 'PENDING';
  const detail = [duration ? `${duration} min` : null, price ? `${price} ${held ? 'held until confirmed' : 'paid'}` : null].filter(Boolean).join(' · ');

  const isCaller = live?.role === 'caller' && !booking.isHopeWish;
  const room = live && !booking.isHopeWish ? roomState(start, duration, status, now) : 'over';
  const canJoin = isCaller && room === 'open';
  const cancelRequested = !!live?.cancelRequested && (status === 'CONFIRMED' || status === 'PENDING');
  const canChange = isCaller && !cancelRequested && room === 'before' && (status === 'CONFIRMED' || status === 'PENDING');
  const title = booking.isHopeWish ? 'Hope Wish video' : booking.peerName ? `Call with ${booking.peerName}` : 'Booked call';
  const joinAt = live ? fmtTime(roomOpensAt(start)) : '';

  const actionStyle = (primary: boolean) => ({
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: 10,
    backgroundColor: primary ? c.primaryStrong : c.surface2,
  });

  return (
    <View
      style={{
        width: Math.min(width * 0.82, 340),
        alignSelf: isOwn ? 'flex-end' : 'flex-start',
        marginHorizontal: 12,
        marginVertical: 2,
        borderRadius: 20,
        padding: 14,
        backgroundColor: c.cardBg,
        borderWidth: 1,
        borderColor: c.hairline,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 13.5, fontWeight: '600', color: c.textSecondary }} numberOfLines={1}>{title}</Text>
        {cancelRequested ? <StatusChip label="Cancel requested" tone="wait" /> : <StatusChip status={status} refunded={live?.refunded} />}
      </View>
      {when ? <Text style={{ fontSize: 20, fontWeight: '800', color: c.textPrimary, marginTop: 8 }}>{when}</Text> : null}
      {detail ? <Text style={{ fontSize: 14, color: c.textSecondary, marginTop: 2 }}>{detail}</Text> : null}

      {canChange || canJoin ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {canChange ? (
            <Pressable
              style={actionStyle(false)}
              onPress={() => navigation.navigate('BookingReschedule', { bookingId: booking.bookingId })}
              accessibilityRole="button"
              accessibilityLabel={`Change time, ${chipFor(status).label}`}
            >
              <Text style={{ fontSize: 15, fontWeight: '600', color: c.textPrimary }}>Change time</Text>
            </Pressable>
          ) : null}
          {canJoin ? (
            <Pressable
              style={actionStyle(true)}
              onPress={() => navigation.navigate('BookingWaitingRoom', { bookingId: booking.bookingId })}
              accessibilityRole="button"
              accessibilityLabel={`Join the call, room opens ${joinAt}`}
            >
              <Text style={{ fontSize: 15, fontWeight: '600', color: '#fff' }}>Join at {joinAt}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <Pressable onPress={openBookings} accessibilityRole="link" accessibilityLabel={`View booking details, number ${booking.bookingId}`} style={{ minHeight: 44, justifyContent: 'center', marginTop: canChange || canJoin ? 2 : 6 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.textSecondary }}>View details · #{booking.bookingId}</Text>
      </Pressable>
    </View>
  );
}

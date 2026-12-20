import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useColors } from '../context/ThemeContext';
import { Avatar, Button, EmptyState, ErrorState, NavHeader } from '../ui';
import { OutlineButton, SummaryCard } from '../components/booking/creator';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { confirmBooking, fetchMyBookingsOrNull, rejectBooking } from '../services/premiumCallService';
import { currencyForCountry, convertFromUSD } from '../utils/currency';
import { CAN_SUGGEST_TIMES, getRequestDeadline, getSampleRequest, suggestAnotherTime, type RequestDetail } from '../services/v2/bookingCreator';
import { Toast } from '../components/Toast';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { Dialog } from '../components/AppDialog';

const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** HopeChat 2.0 `bkrequest`: everything needed to decide, with a deadline. */
export default function BookingRequestScreen() {
  const c = useColors();
  const nav = useNavigation();
  const { params } = useRoute<RouteProp<RootStackNavigatorParamList, 'BookingRequest'>>();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const currency = currencyForCountry(profile?.country);

  const [req, setReq] = useState<RequestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [answered, setAnswered] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<null | 'accept' | 'suggest' | 'decline'>(null);

  useEffect(() => {
    (async () => {
      setLoadFailed(false);
      const bid = params?.bookingId != null ? Number(params.bookingId) : null;
      if (bid != null && token) {
        const list = await fetchMyBookingsOrNull('callee', token);
        if (!list) {
          setLoadFailed(true);
          setLoading(false);
          return;
        }
        const b = list.find(x => x.id === bid);
        if (b && b.status !== 'PENDING') {
          setAnswered(true);
          setLoading(false);
          return;
        }
        if (b) {
          setReq({
            id: b.id,
            callerName: (b as { caller?: { name?: string } }).caller?.name || 'A caller',
            durationMinutes: b.durationMinutes,
            amountUSD: b.totalAmount,
            payoutUSD: b.calleePayout,
            scheduledAt: b.scheduledAt,
            note: b.callerNote ?? '',
            deadlineAt: getRequestDeadline(b as { respondBy?: string | null }),
          });
          setLoading(false);
          return;
        }
      }
      // No real booking behind this route (e.g. opened for preview): sample request.
      setReq(await getSampleRequest());
      setLoading(false);
    })();
  }, [params?.bookingId, token, attempt]);

  const price = req ? convertFromUSD(req.amountUSD, currency).display : '';

  const done = (msg: string) => {
    Toast.success(msg);
    nav.goBack();
  };

  const accept = async () => {
    if (!req) return;
    setBusy('accept');
    const ok = req.id == null ? true : token ? await confirmBooking(req.id, token) : false;
    setBusy(null);
    if (ok) done('Booking confirmed');
    else Toast.error('Could not confirm. Please try again.');
  };

  const suggest = async () => {
    if (!req) return;
    setBusy('suggest');
    const ok = await suggestAnotherTime(req.id);
    setBusy(null);
    if (ok) done('Your open slots were sent to the caller');
    else Toast.error('Could not send your times. Please try again.');
  };

  const decline = () => {
    if (!req) return;
    Dialog.alert('Decline this booking?', `${req.callerName} is refunded ${price} right away.`, [
      { text: 'Keep the request', style: 'cancel' },
      {
        text: 'Decline',
        style: 'destructive',
        onPress: async () => {
          setBusy('decline');
          const ok = req.id == null ? true : token ? await rejectBooking(req.id, token) : false;
          setBusy(null);
          if (ok) done('Declined. The caller was refunded.');
          else Toast.error('Could not decline. Please try again.');
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="A booking to approve" onBack={() => nav.goBack()} />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={c.primary} accessibilityLabel="Loading the request" />
      ) : loadFailed ? (
        <ErrorState onRetry={() => { setLoading(true); setAttempt(a => a + 1); }} />
      ) : answered ? (
        <EmptyState title="Already answered" body="This booking is no longer waiting for you." />
      ) : !req ? (
        <EmptyState title="Booking not found" body="It may have been answered or refunded already." />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 20, paddingBottom: 40 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, marginBottom: 14 }}>
            <Avatar name={req.callerName} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: c.textPrimary }}>{req.callerName}</Text>
              <Text style={{ fontSize: 14, color: c.textSecondary }}>{`Video call · ${req.durationMinutes} min · ${price}`}</Text>
            </View>
          </View>

          <SummaryCard
            lines={[
              { label: 'When', value: when(req.scheduledAt) },
              ...(req.note ? [{ label: 'Note', value: req.note }] : []),
              { label: 'You receive', value: convertFromUSD(req.payoutUSD, currency).display },
              { label: 'Answer by', value: req.deadlineAt ? when(req.deadlineAt) : 'Within 24 hours' },
            ]}
          />

          <View style={{ paddingHorizontal: 20, gap: 10 }}>
            <Button title="Approve" size="lg" loading={busy === 'accept'} disabled={busy != null} onPress={accept} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {CAN_SUGGEST_TIMES ? <OutlineButton title="Suggest a time" loading={busy === 'suggest'} disabled={busy != null} onPress={suggest} style={{ flex: 1 }} /> : null}
              <OutlineButton title="Decline" danger loading={busy === 'decline'} disabled={busy != null} onPress={decline} style={{ flex: 1 }} />
            </View>
          </View>
          <Text style={{ textAlign: 'center', fontSize: 13, lineHeight: 18, color: c.textSecondary, marginHorizontal: 20, marginTop: 12 }}>
            {`If you decline, ${req.callerName} is refunded ${price} right away. If nobody answers, it is refunded after 24 hours.`}
          </Text>
        </ScrollView>
      )}
    </View>
  );
}

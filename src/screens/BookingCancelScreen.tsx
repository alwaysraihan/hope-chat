/**
 * HopeChat 2.0 `bookcancel`: the refund is worked out before confirming, from
 * the policy shown at booking. Changing the time is offered first.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../context/ThemeContext';
import { Button, Chip, EmptyState, NavHeader } from '../ui';
import { Shield } from 'lucide-react-native';
import { BottomBar, OutlineDangerButton } from '../components/booking/after/Buttons';
import { NoteLine, Summary } from '../components/booking/after/Summary';
import { StatusChip } from '../components/booking/after/StatusChip';
import { useBookingTones } from '../components/booking/after/palette';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { convertFromUSD, currencyForCountry } from '../utils/currency';
import { useBooking, usePeerInfo } from '../components/booking/caller/useBooking';
import { fmtDay, fmtTime } from '../components/booking/caller/format';
import {
  CANCEL_REASONS,
  canChangeFree,
  cancelBookingNow,
  cancelIsInstant,
  fetchRefundPreview,
  getCreatorBookingMetaSync,
  getRefundPreview,
  type RefundPreview,
} from '../services/v2/bookingCaller';
import { Toast } from '../components/Toast';

export default function BookingCancelScreen() {
  const c = useColors();
  const tone = useBookingTones();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<RootStackNavigatorParamList, 'BookingCancel'>>();
  const { booking, loading, token } = useBooking(params?.bookingId);
  const peer = usePeerInfo(booking?.calleeId, booking?.callee);
  const profile = useAppSelector(selectHopenityProfile);
  const cur = currencyForCountry(profile?.country);
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const meta = useMemo(() => getCreatorBookingMetaSync(booking?.calleeId ?? ''), [booking?.calleeId]);
  // The server's refund figure, when it has one (it also tells us a cancel refunds at once).
  const [serverPreview, setServerPreview] = useState<RefundPreview | null>(null);
  const [instant, setInstant] = useState(cancelIsInstant());
  useEffect(() => {
    if (!booking) return;
    let live = true;
    fetchRefundPreview(booking).then(p => { if (live && p) { setServerPreview(p); setInstant(true); } });
    return () => { live = false; };
  }, [booking]);

  if (loading) return <View style={{ flex: 1, backgroundColor: c.background, justifyContent: 'center' }}><ActivityIndicator color={c.primary} /></View>;

  const preview = booking ? serverPreview ?? getRefundPreview(booking, meta) : null;
  const refund = booking && preview ? convertFromUSD(booking.totalAmount * preview.fraction, cur).display : '';
  const first = (peer?.name ?? 'the creator').split(' ')[0];
  const paid = booking ? convertFromUSD(booking.totalAmount, cur).display : '';
  const cancellable = booking ? booking.status === 'CONFIRMED' || booking.status === 'PENDING' : false;
  // Until the server refunds on cancel, a cancel is a request an admin approves: say so.
  const reasonText = preview ? (instant ? preview.reason : preview.reason.replace(/ It goes to your HopeChat balance now\./, '')) : '';

  const cancel = async () => {
    if (!booking || !token) return;
    setBusy(true);
    const r = await cancelBookingNow(booking.id, reason ?? '', token);
    setBusy(false);
    if (r.ok) {
      Toast.success(r.instant === false ? 'Cancellation requested. We’ll tell you when it’s approved.' : preview?.full ? 'Cancelled. Your refund is on its way.' : 'Cancelled.');
      nav.navigate('MyBookings');
    } else Toast.error(r.message ?? 'Could not cancel. Please try again.');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <NavHeader title="Cancel this call?" onBack={() => nav.goBack()} />
      {!booking || !preview ? (
        <EmptyState title="Booking not found" />
      ) : !cancellable ? (
        <EmptyState
          title="This booking can’t be cancelled"
          body="It has already ended or been cancelled."
          action={<StatusChip status={booking.status} refunded={(booking.refundedAmount ?? 0) > 0} />}
        />
      ) : (
        <>
          <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: 16 }}>
            <Summary
              rows={[
                { label: peer?.name ?? 'Call', value: `${fmtDay(new Date(booking.scheduledAt))}, ${fmtTime(new Date(booking.scheduledAt))}` },
                { label: 'You paid', value: paid },
                { label: instant ? 'You get back' : 'You get back if approved', value: refund, total: true, color: preview.full ? tone.okFg : c.textPrimary },
                { label: 'Refunded to', value: preview.full ? (instant ? 'HopeChat balance, now' : 'HopeChat balance') : 'No refund' },
              ]}
            />
            <NoteLine icon={<Shield size={16} color={c.textSecondary} />} text={reasonText} />
            {!instant ? (
              <NoteLine icon={<Shield size={16} color={c.textSecondary} />} text="Cancelling sends a request. We’ll tell you when it’s approved." />
            ) : null}
            <Text style={{ paddingHorizontal: 20, fontSize: 13.5, fontWeight: '600', color: c.textPrimary, marginTop: 6, marginBottom: 8 }}>
              Want to tell {first} why? (optional)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20 }}>
              {CANCEL_REASONS.map(r => (
                <Chip key={r} label={r} active={reason === r} onPress={() => setReason(reason === r ? null : r)} />
              ))}
            </View>
          </ScrollView>
          <BottomBar bg={c.surface}>
            <Button title="Keep my booking" onPress={() => nav.goBack()} />
            {canChangeFree(booking, meta) ? (
              <Button variant="secondary" title="Change the time instead" onPress={() => nav.replace('BookingReschedule', { bookingId: booking.id })} />
            ) : null}
            <OutlineDangerButton
              title={!instant ? 'Request cancellation' : preview.full ? `Cancel and refund ${refund}` : 'Cancel the call'}
              loading={busy}
              onPress={cancel}
            />
          </BottomBar>
        </>
      )}
    </View>
  );
}

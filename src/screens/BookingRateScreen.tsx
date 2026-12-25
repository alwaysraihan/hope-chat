/**
 * HopeChat 2.0 `bookrate`: a quick rating while the call is fresh, with
 * "Report a problem" next to it (reporting within 24 hours pauses the payout).
 */
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Star } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Avatar, Button, Chip, EmptyState, NavHeader, type as t } from '../ui';
import { BottomBar, QuietLink } from '../components/booking/after/Buttons';
import { useBookingTones } from '../components/booking/after/palette';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { reportBooking } from '../services/premiumCallService';
import { useBooking, usePeerInfo } from '../components/booking/caller/useBooking';
import { fmtTime } from '../components/booking/caller/format';
import { getCreatorBookingMetaSync, submitBookingRating } from '../services/v2/bookingCaller';
import { Toast } from '../components/Toast';

const PROBLEMS = ['They didn’t join', 'Bad connection', 'Rude or unsafe', 'Something else'];

export default function BookingRateScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const tone = useBookingTones();
  const { params } = useRoute<RouteProp<RootStackNavigatorParamList, 'BookingRate'>>();
  const { booking, loading, token } = useBooking(params?.bookingId);
  const peer = usePeerInfo(booking?.calleeId, booking?.callee);
  const [stars, setStars] = useState(0);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (loading) return <View style={{ flex: 1, backgroundColor: c.background, justifyContent: 'center' }}><ActivityIndicator color={c.primary} /></View>;
  if (!booking) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader onBack={() => nav.goBack()} />
        <EmptyState title="Booking not found" />
      </View>
    );
  }
  const meta = getCreatorBookingMetaSync(booking.calleeId);
  const first = (peer?.name ?? 'their').split(' ')[0];
  const ended = new Date(new Date(booking.scheduledAt).getTime() + booking.durationMinutes * 60_000);

  const send = async () => {
    if (!token || !stars) return;
    setBusy(true);
    const r = await submitBookingRating(booking.id, stars, [], token);
    setBusy(false);
    if (r.ok) {
      Toast.success('Thanks for rating');
      nav.navigate('MyBookings');
    } else Toast.error('Could not send your rating. Please try again.');
  };

  const report = async () => {
    if (!token || !problem) return;
    setBusy(true);
    const r = await reportBooking(booking.id, { reason: problem }, token);
    setBusy(false);
    if (r.ok) {
      Toast.success(r.message ?? 'Report sent. Support will look into it.');
      nav.navigate('MyBookings');
    } else Toast.error(r.message ?? 'Could not send the report. Please try again.');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader onBack={() => nav.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        <View style={{ alignItems: 'center', paddingHorizontal: 30, paddingTop: 30 }}>
          <Avatar uri={peer?.avatarUrl} name={peer?.name} size={76} />
          <Text style={[t.largeTitle, { color: c.textPrimary, fontSize: 24, textAlign: 'center', marginTop: 14 }]}>
            How was your call with {peer?.name ?? 'them'}?
          </Text>
          <Text style={{ color: c.textSecondary, fontSize: 14.5, marginTop: 6 }}>
            {booking.durationMinutes} min · ended {fmtTime(ended)}
          </Text>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 18 }}>
            {[1, 2, 3, 4, 5].map(n => (
              <Pressable
                key={n}
                onPress={() => setStars(n)}
                accessibilityRole="radio"
                accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
                accessibilityState={{ selected: n === stars }}
                style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <Star size={36} color={tone.star} fill={n <= stars ? tone.star : 'transparent'} />
              </Pressable>
            ))}
          </View>
        </View>
        {reporting ? (
          <View style={{ marginHorizontal: 16, marginTop: 24, borderRadius: 20, backgroundColor: c.surface, padding: 14 }}>
            <Text style={{ fontWeight: '700', color: c.textPrimary, fontSize: 15 }}>What went wrong?</Text>
            <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 2, marginBottom: 10, lineHeight: 18 }}>
              Reporting within {meta.payoutDelayHours} hours pauses {first}’s payout until support looks at it.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {PROBLEMS.map(p => <Chip key={p} label={p} active={problem === p} onPress={() => setProblem(p)} />)}
            </View>
            <View style={{ marginTop: 12 }}>
              <Button variant="danger" size="md" title="Send report" disabled={!problem} loading={busy} onPress={report} />
            </View>
          </View>
        ) : null}
      </ScrollView>
      <BottomBar bg={c.background}>
        <Button title="Send rating" disabled={!stars} loading={busy && !reporting} onPress={send} />
        <QuietLink
          subtle
          title={reporting ? 'Never mind' : 'Report a problem'}
          hint={reporting ? undefined : 'Pauses the payout until support looks at it'}
          onPress={() => setReporting(v => !v)}
        />
        {!reporting ? (
          <Text style={{ textAlign: 'center', fontSize: 12.5, color: c.textSecondary, marginTop: -8 }}>
            Reporting a problem pauses {first}’s payout until support looks.
          </Text>
        ) : null}
      </BottomBar>
    </View>
  );
}

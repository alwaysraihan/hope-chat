/**
 * Book a call (HopeChat 2.0 `bookcall` + `bookpay`). One page: who, length with
 * prices, day strip, time slots (soonest free one pre-picked, taken ones
 * crossed out), optional note, the refund rule, and a sticky price + Continue.
 * Continue opens the "Confirm and pay" sheet; paying opens BookingConfirmed.
 */
import React, { useMemo, useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarClock } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useColors } from '../context/ThemeContext';
import { Button, EmptyState, NavHeader } from '../ui';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { convertFromUSD, currencyForCountry } from '../utils/currency';
import { formatTimezoneLabel } from '../utils/timezone';
import { Toast } from '../components/Toast';
import { DatePickerSheet } from '../components/DatePickerSheet';
import { Dialog } from '../components/AppDialog';
import { CreatorHead, DayStrip, RuleLine, SecLabel, SlotGrid, StepBar, type DayItem } from '../components/booking/caller/parts';
import { fmtDay, fmtTime, refundRuleText } from '../components/booking/caller/format';
import { fmt12 } from '../components/booking/caller/slots';
import { DURATION_OPTIONS, useBookingSlots } from '../components/booking/caller/useBookingSlots';
import { usePayFlow } from '../components/booking/caller/usePayFlow';
import { LengthChips } from '../components/booking/caller/LengthChips';
import { PaySheet } from '../components/booking/caller/PaySheet';
import { getCreatorBookingMeta, type CreatorBookingMeta } from '../services/v2/bookingCaller';

// Other screens import these from here.
export { generateSlots, fmt12 } from '../components/booking/caller/slots';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'BookCall'>;

export default function BookCallScreen({ navigation, route }: Props) {
  const { targetUserId, targetName, targetAvatar } = route.params;
  const insets = useSafeAreaInsets();
  const c = useColors();
  const token = useAppSelector(selectAuthToken);
  const userProfile = useAppSelector(selectHopenityProfile);
  const cur = useMemo(() => currencyForCountry(userProfile?.country), [userProfile?.country]);

  const sl = useBookingSlots(targetUserId, targetName);
  const [callType, setCallType] = useState<'single' | 'group'>('single');
  const [topic, setTopic] = useState('');
  const [note, setNote] = useState('');
  const [terms, setTerms] = useState(false);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [meta, setMeta] = useState<CreatorBookingMeta | null>(null);

  React.useEffect(() => {
    if (!targetUserId) {
      Dialog.alert('Invalid link', 'This booking link is not valid.', [{ text: 'OK', onPress: () => navigation.goBack() }]);
      return;
    }
    getCreatorBookingMeta(targetUserId).then(setMeta).catch(() => {});
  }, [targetUserId, navigation]);

  const totalUSD = sl.selectedDuration ? sl.priceForDuration(sl.selectedDuration) : null;
  const total = totalUSD != null ? convertFromUSD(totalUSD, cur).display : null;
  const pay = usePayFlow({
    token, targetUserId, targetName, callType, topic, note,
    durationMinutes: sl.selectedDuration, scheduledAt: sl.scheduledAt, totalPriceUSD: totalUSD, currency: cur,
    onBooked: bookingId => navigation.replace('BookingConfirmed', { bookingId, pending: meta ? !meta.autoConfirm : false }),
  });

  if (sl.loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: c.background }}>
        <ActivityIndicator size="large" color={c.primary} />
        <Text style={{ color: c.textSecondary, fontSize: 14 }}>Loading availability…</Text>
      </View>
    );
  }
  if (sl.loadError) {
    return (
      <View style={{ flex: 1, backgroundColor: c.surface }}>
        <NavHeader title="Book a call" onBack={() => navigation.goBack()} />
        <EmptyState
          icon={<CalendarClock size={40} color={c.textSecondary} />}
          title="Booking unavailable"
          body={sl.loadError}
          action={<Button title="Try again" size="md" onPress={sl.reload} />}
        />
      </View>
    );
  }

  const profile = sl.profile;
  const firstName = targetName.split(' ')[0];
  const dayItems: DayItem[] = Array.from({ length: 8 }, (_, i) => {
    const t = sl.todayMidnight;
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i);
    return {
      key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
      dow: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
      num: d.getDate(),
      free: sl.isDateAvailable(d.getFullYear(), d.getMonth(), d.getDate()),
    };
  });
  const activeDayKey = sl.selectedDay != null ? `${sl.calendarYear}-${sl.calendarMonth}-${sl.selectedDay}` : null;
  const slotItems = sl.slotEntries.map(e => ({ key: e.time, label: fmt12(e.time), off: e.taken }));
  const anyTaken = sl.slotEntries.some(e => e.taken);
  const durLabel = DURATION_OPTIONS.find(o => o.minutes === sl.selectedDuration)?.label ?? '';
  const sched = sl.scheduledAt;
  const whenShort = sched ? `${fmtDay(sched)} ${fmtTime(sched)}` : null;
  const whenLong = sched && sl.selectedDuration
    ? `${fmtDay(sched)}, ${fmtTime(sched)} – ${fmtTime(new Date(sched.getTime() + sl.selectedDuration * 60_000))}`
    : '';
  const refundRule = refundRuleText({ fullRefundHours: meta?.fullRefundHours ?? 2, firstName });
  const canContinue = !!sl.selectedDuration && !!sched && totalUSD != null;

  const shortUSD = pay.balanceUSD != null && totalUSD != null ? Math.max(0, totalUSD - pay.balanceUSD) : 0;
  const sum = {
    who: targetName,
    when: whenLong,
    total: total ?? '',
    balanceAfter: pay.balanceUSD != null && totalUSD != null ? convertFromUSD(Math.max(0, pay.balanceUSD - totalUSD), cur).display : null,
    short: shortUSD > 0.004,
    shortBy: convertFromUSD(shortUSD, cur).display,
    refundRule,
    held: `Held until the call ends. ${firstName} is paid ${meta?.payoutDelayHours ?? 24} hours later, unless you report a problem.`,
  };

  const field = { marginHorizontal: 14, marginTop: 12, borderRadius: 16, backgroundColor: c.cardBg, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8 } as const;
  const hint = { fontSize: 13, color: c.textSecondary, paddingHorizontal: 20, paddingBottom: 6 } as const;

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <NavHeader title="Book a call" onBack={() => navigation.goBack()} />
      <KeyboardAwareScrollView bottomOffset={24} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 6, paddingBottom: insets.bottom + 140 }}>
        <StepBar step={1} label="Choose a time" />
        <CreatorHead
          name={targetName}
          uri={targetAvatar}
          sub={profile?.expertise?.length ? profile.expertise.slice(0, 3).join(' · ') : profile?.bio}
          tags={[
            ...(meta?.autoConfirm ? [{ label: 'Confirms instantly', color: c.success }] : []),
            ...(meta?.rating && meta.callsCount ? [{ label: `${meta.rating.toFixed(1)} rating · ${meta.callsCount} calls`, color: c.warning }] : []),
          ]}
        />
        <View style={{ flexDirection: 'row', marginHorizontal: 14, marginBottom: 14, padding: 3, borderRadius: 12, backgroundColor: c.surface2 }}>
          {(['single', 'group'] as const).map(k => (
            <Pressable
              key={k}
              onPress={() => setCallType(k)}
              accessibilityRole="button"
              accessibilityState={{ selected: callType === k }}
              style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: callType === k ? c.cardBg : 'transparent' }}
            >
              <Text style={{ fontSize: 14, fontWeight: '600', color: callType === k ? c.textPrimary : c.textSecondary }}>{k === 'single' ? 'One-to-one' : 'Group call'}</Text>
            </Pressable>
          ))}
        </View>
        {callType === 'group' ? <Text style={hint}>Group calls take up to 4 members.</Text> : null}

        <SecLabel>How long</SecLabel>
        <LengthChips
          active={sl.selectedDuration}
          priceText={m => { const p = sl.priceForDuration(m); return p == null ? null : convertFromUSD(p, cur).display; }}
          onPick={sl.pickDuration}
        />

        <SecLabel
          right={
            <Pressable
              onPress={() => (sl.selectedDuration ? setDateSheetOpen(true) : Toast.info('Please select a length first.'))}
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center', marginVertical: -12 }}
            >
              <Text style={{ color: c.primaryStrong, fontWeight: '700', fontSize: 14 }}>Full calendar</Text>
            </Pressable>
          }
        >
          Pick a time
        </SecLabel>
        <Text style={[hint, { paddingBottom: 8 }]}>
          Shown in your time ({formatTimezoneLabel(sl.viewerTz)}).
          {sl.viewerTz !== sl.creatorTz ? ` ${firstName} is in ${formatTimezoneLabel(sl.creatorTz)}.` : ''}
        </Text>
        <DayStrip days={dayItems} active={activeDayKey} onPick={k => { const [y, m, d] = k.split('-').map(Number); sl.pickDate(y, m, d); }} />
        {sl.slotsLoading ? (
          <ActivityIndicator color={c.primary} style={{ marginVertical: 12 }} />
        ) : slotItems.length === 0 ? (
          <Text style={hint}>No free times on this day. Try another day.</Text>
        ) : (
          <>
            <SlotGrid slots={slotItems} active={sl.selectedTime} onPick={sl.pickTime} />
            <Text style={[hint, { marginTop: 8 }]}>
              {!sl.pickedManually ? 'Next free time is already picked. ' : ''}{anyTaken ? 'Crossed-out times are taken.' : ''}
            </Text>
          </>
        )}

        <DatePickerSheet
          visible={dateSheetOpen}
          initialDate={sl.selectedDate}
          onClose={() => { setDateSheetOpen(false); sl.setSheetPickedDate(null); }}
          onConfirm={({ date, time }) => {
            sl.pickDate(date.getFullYear(), date.getMonth(), date.getDate(), time ?? null);
            sl.setSheetPickedDate(null);
            setDateSheetOpen(false);
          }}
          isDateAvailable={sl.isDateAvailable}
          availableSlots={sl.availableSlots}
          slotsLoading={sl.slotsLoading}
          maxDate={sl.maxBookingDate}
          mode="datetime"
          title="Select Date & Time"
          confirmLabel="Confirm date & time"
          onDayChange={sl.setSheetPickedDate}
        />

        <View style={field}>
          <Text style={{ fontSize: 12.5, color: c.textSecondary }}>Topic (optional) · {topic.length}/255</Text>
          <TextInput
            value={topic}
            onChangeText={t => setTopic(t.slice(0, 255))}
            style={{ fontSize: 15.5, color: c.textPrimary, paddingVertical: 8, minHeight: 44 }}
            placeholder="A short, clear title"
            placeholderTextColor={c.textTertiary}
            accessibilityLabel="Call topic, optional"
            returnKeyType="next"
          />
        </View>
        <View style={field}>
          <Text style={{ fontSize: 12.5, color: c.textSecondary }}>Note for {firstName} (optional) · {note.length}/3000</Text>
          <TextInput
            value={note}
            onChangeText={t => setNote(t.slice(0, 3000))}
            style={{ fontSize: 15.5, color: c.textPrimary, paddingVertical: 8, minHeight: 84 }}
            multiline
            textAlignVertical="top"
            placeholder={`What should ${firstName} know before the call?`}
            placeholderTextColor={c.textTertiary}
            accessibilityLabel={`Note for ${firstName}, optional`}
          />
        </View>
        <View style={{ marginTop: 6 }}>
          <RuleLine text={refundRule} />
        </View>
      </KeyboardAwareScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 12, backgroundColor: c.cardBg, borderTopWidth: 0.5, borderTopColor: c.border }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: c.textPrimary }}>{total ?? '—'}</Text>
          <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>{durLabel}{whenShort ? ` · ${whenShort}` : ''}</Text>
        </View>
        <Button title="Continue" disabled={!canContinue} onPress={() => pay.setPayOpen(true)} style={{ minWidth: 140 }} />
      </View>

      <PaySheet pay={pay} sum={sum} terms={terms} onToggleTerms={() => setTerms(v => !v)} canPay={canContinue} />
    </View>
  );
}

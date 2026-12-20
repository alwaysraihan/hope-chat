import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { CalendarClock, CalendarDays, CalendarOff, Clock, Coffee, Flag, Moon, ShieldCheck, Undo2, Wallet } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { EmptyState, Group, NavHeader, Row, SectionLabel, radius } from '../ui';
import { Toast } from '../components/Toast';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackNavigatorParamList } from '../types/navigators';
import {
  BREAK_OPTIONS,
  CHANGE_CUTOFF_OPTIONS,
  MAX_CALLS_OPTIONS,
  MIN_NOTICE_OPTIONS,
  REFUND_CUTOFF_OPTIONS,
  WINDOW_OPTIONS,
  getBookingRules,
  saveBookingRules,
  type BookingRules,
} from '../services/v2/bookingCreator';
import { ChoiceSheet, DaysOffSheet, tile, type Choice } from '../components/booking/creator';

type Key = 'minNoticeHours' | 'windowDays' | 'breakMinutes' | 'maxCallsPerDay' | 'changeCutoffHours' | 'refundCutoffHours';

const hours = (h: number) => (h === 0 ? 'No minimum' : h >= 24 ? `${h / 24} day ahead` : `${h} h ahead`);
const opts = (list: number[], f: (n: number) => string): Choice<number>[] => list.map(n => ({ value: n, label: f(n) }));

type Def = {
  key: Key;
  title: string;
  hint: string;
  options: Choice<number>[];
  value: (r: BookingRules) => string;
};

const DEFS: Def[] = [
  { key: 'minNoticeHours', title: 'Book at least', hint: 'Callers cannot book a slot that starts sooner than this.', options: opts(MIN_NOTICE_OPTIONS, hours), value: r => hours(r.minNoticeHours) },
  { key: 'windowDays', title: 'Book up to', hint: 'Callers see open slots only this many days ahead.', options: opts(WINDOW_OPTIONS, n => `${n} days ahead`), value: r => `${r.windowDays} days ahead` },
  { key: 'breakMinutes', title: 'Break between calls', hint: 'Slots next to a booked call are hidden for this long.', options: opts(BREAK_OPTIONS, n => (n ? `${n} min` : 'No break')), value: r => (r.breakMinutes ? `${r.breakMinutes} min` : 'None') },
  { key: 'maxCallsPerDay', title: 'Most calls in a day', hint: 'Once reached, the day shows as full.', options: opts(MAX_CALLS_OPTIONS, n => `${n} calls`), value: r => String(r.maxCallsPerDay) },
  { key: 'changeCutoffHours', title: 'Free change or refund', hint: 'You can move or change your free hours until this long before a call.', options: opts(CHANGE_CUTOFF_OPTIONS, n => `Up to ${n} h before`), value: r => `Up to ${r.changeCutoffHours} h before` },
  { key: 'refundCutoffHours', title: 'If a caller cancels', hint: 'Cancel earlier than this: full refund. Later: no refund.', options: opts(REFUND_CUTOFF_OPTIONS, n => `Full refund > ${n} h`), value: r => `Full refund > ${r.refundCutoffHours} h` },
];

const ICON: Record<Key, { Icon: typeof Clock; bg: string }> = {
  minNoticeHours: { Icon: Clock, bg: '#0A84FF' },
  windowDays: { Icon: CalendarDays, bg: '#7C5CFF' },
  breakMinutes: { Icon: Coffee, bg: '#FF9F0A' },
  maxCallsPerDay: { Icon: Flag, bg: '#FF4E8C' }, // primaryStrong: white icon needs 3:1
  changeCutoffHours: { Icon: CalendarClock, bg: '#1FB37A' },
  refundCutoffHours: { Icon: Undo2, bg: '#FF9F0A' },
};

/** HopeChat 2.0 `bkrules`: set once, the system follows it. Each rule says what callers see. */
export default function BookingRulesScreen() {
  const c = useColors();
  const nav = useNavigation<NativeStackNavigationProp<RootStackNavigatorParamList>>();
  const [rules, setRules] = useState<BookingRules | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Def | null>(null);
  const [daysOpen, setDaysOpen] = useState(false);

  useEffect(() => {
    getBookingRules().then(r => {
      setRules(r);
      setLoading(false);
    });
  }, []);

  /** Show the change at once, save it through the adapter, and undo it if the save fails. */
  const update = async (patch: Partial<BookingRules>) => {
    if (!rules) return;
    const before = rules;
    setRules({ ...before, ...patch });
    const ok = await saveBookingRules(patch).catch(() => false);
    if (!ok) {
      setRules(before);
      Toast.error('Could not save that rule. It was not changed.');
    }
  };

  const rowFor = (d: Def, first?: boolean) => (
    <Row key={d.key} first={first} {...tile(ICON[d.key].Icon, ICON[d.key].bg)} title={d.title} value={rules ? d.value(rules) : ''} onPress={() => setEditing(d)} />
  );
  const byKey = (k: Key) => DEFS.find(d => d.key === k) as Def;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Booking rules" onBack={() => nav.goBack()} />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={c.primary} accessibilityLabel="Loading your rules" />
      ) : !rules ? (
        <EmptyState title="Booking rules are not available yet" body="Your weekly hours and prices still work. Rules will appear here when they are ready." />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: 40 }}>
          <Text style={{ marginHorizontal: 20, marginBottom: 12, fontSize: 14, lineHeight: 20, color: c.textSecondary }}>
            Set once, followed for every booking.
          </Text>

          <View style={{ marginHorizontal: 14, borderRadius: radius.card, backgroundColor: c.cardBg, padding: 14 }}>
            <Row
              first
              title="Confirm bookings automatically"
              subtitle="Off means you approve each one. Unanswered requests are refunded after 24 hours."
              toggle={{ value: rules.autoConfirm, onChange: v => void update({ autoConfirm: v }) }}
            />
          </View>

          <SectionLabel>Hours and prices</SectionLabel>
          <Group>
            <Row first {...tile(CalendarDays, '#0A84FF')} title="Weekly hours" onPress={() => nav.navigate('PremiumCallSetup')} />
            <Row {...tile(Wallet, '#1FB37A')} title="Prices per length" onPress={() => nav.navigate('PremiumCallSetup')} />
          </Group>

          <SectionLabel>Spacing</SectionLabel>
          <Group>
            {(['minNoticeHours', 'windowDays', 'breakMinutes', 'maxCallsPerDay'] as Key[]).map((k, i) => rowFor(byKey(k), i === 0))}
          </Group>

          <SectionLabel>If plans change</SectionLabel>
          <Group>
            {rowFor(byKey('changeCutoffHours'), true)}
            {rowFor(byKey('refundCutoffHours'))}
            <Row {...tile(ShieldCheck, c.error)} title="If you can't make it" subtitle="Caller is refunded and offered your next time" chevron={false} />
          </Group>

          <SectionLabel>Time off</SectionLabel>
          <Group>
            <Row
              first
              {...tile(Moon, '#3A3A44')}
              title="Pause new bookings"
              subtitle="Booked calls stay as they are"
              toggle={{ value: rules.paused, onChange: v => void update({ paused: v }) }}
            />
            <Row
              {...tile(CalendarOff, '#8E8E99')}
              title="Days off"
              subtitle="Callers see these days as closed"
              value={rules.daysOff.length ? (rules.daysOff.length === 1 ? rules.daysOff[0] : `${rules.daysOff.length} set`) : 'None'}
              onPress={() => setDaysOpen(true)}
            />
          </Group>
        </ScrollView>
      )}

      {editing && rules ? (
        <ChoiceSheet
          visible
          title={editing.title}
          hint={editing.hint}
          options={editing.options}
          selected={rules[editing.key]}
          onSelect={v => void update({ [editing.key]: v } as Partial<BookingRules>)}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {rules ? <DaysOffSheet visible={daysOpen} days={rules.daysOff} onChange={d => void update({ daysOff: d })} onClose={() => setDaysOpen(false)} /> : null}
    </View>
  );
}

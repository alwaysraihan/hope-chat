/** Shared HopeChat 2.0 building blocks for the caller booking screens. */
import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Clock, Shield, X } from 'lucide-react-native';
import { useAppTheme, useColors } from '../../../context/ThemeContext';
import { Avatar, radius, type } from '../../../ui';

/** Darkens a #RRGGBB colour; bright tag colours need it to be readable as small text on light tints. */
function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = (v: number) => Math.round(v * f).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

export function Tag({ label, color }: { label: string; color: string }) {
  const { isDark } = useAppTheme();
  // Light mode: about 0.55 of the colour gives 4.5:1+ on its own 13% tint.
  const text = isDark || !/^#[0-9a-f]{6}$/i.test(color) ? color : shade(color, 0.55);
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 9, height: 24, borderRadius: 12, justifyContent: 'center', backgroundColor: `${color}22` }}>
      <Text style={{ color: text, fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

/** Prototype BKHEAD: who you are booking, with trust tags. */
export function CreatorHead({
  name,
  uri,
  sub,
  tags,
  online,
}: {
  name: string;
  uri?: string | null;
  sub?: string | null;
  tags?: { label: string; color: string }[];
  online?: boolean;
}) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 14, marginBottom: 12, borderRadius: radius.card, backgroundColor: c.cardBg, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <Avatar uri={uri} name={name} size={56} online={online} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{name}</Text>
        {sub ? <Text style={{ fontSize: 13, color: c.textSecondary, lineHeight: 17 }} numberOfLines={2}>{sub}</Text> : null}
        {tags?.length ? (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            {tags.map(t => <Tag key={t.label} label={t.label} color={t.color} />)}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export type AutoStep = { icon: React.ReactNode; color: string; title: string; sub: string; done?: boolean };

/** Prototype AUTO: the steps HopeChat takes on its own. */
export function AutoSteps({ steps }: { steps: AutoStep[] }) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 14, marginBottom: 12, borderRadius: radius.card, backgroundColor: c.cardBg, paddingVertical: 4 }}>
      {steps.map((s, k) => (
        <View key={s.title} style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
          {k < steps.length - 1 ? (
            <View style={{ position: 'absolute', left: 30, top: 44, bottom: -6, width: 2, backgroundColor: s.done ? c.success : c.surface2 }} />
          ) : null}
          <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: s.done ? c.success : `${s.color}24`, zIndex: 1 }}>
            {s.done ? <Check size={17} color="#fff" strokeWidth={3} /> : s.icon}
          </View>
          <View style={{ flex: 1, paddingTop: 1 }}>
            <Text style={{ fontSize: 14.5, fontWeight: '700', color: c.textPrimary }}>{s.title}</Text>
            <Text style={{ fontSize: 13, color: c.textSecondary, lineHeight: 18 }}>{s.sub}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function Held({ icon, text }: { icon?: React.ReactNode; text: string }) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 22, flexDirection: 'row', gap: 6 }}>
      {icon ? <View style={{ marginTop: 2 }}>{icon}</View> : null}
      <Text style={{ flex: 1, fontSize: 12.5, color: c.textSecondary, lineHeight: 18 }}>{text}</Text>
    </View>
  );
}

export function SecLabel({ children, right }: { children: string; right?: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 6, marginBottom: 8 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: c.textSecondary, textTransform: 'uppercase', letterSpacing: 0.3 }}>{children}</Text>
      {right}
    </View>
  );
}

export type DayItem = { key: string; dow: string; num: number; free: boolean };

/** Prototype .day strip. */
export function DayStrip({ days, active, onPick }: { days: DayItem[]; active: string | null; onPick: (key: string) => void }) {
  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 14, paddingBottom: 14 }}>
      {days.map(d => {
        const on = d.key === active;
        return (
          <Pressable
            key={d.key}
            disabled={!d.free}
            onPress={() => onPick(d.key)}
            style={{ width: 52, minHeight: 66, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? c.textPrimary : c.cardBg, opacity: d.free || on ? 1 : 0.4 }}
            accessibilityRole="button"
            accessibilityLabel={`${d.dow} ${d.num}${d.free ? '' : ', no free times'}`}
            accessibilityState={{ selected: on, disabled: !d.free }}
          >
            <Text style={{ fontSize: 11.5, fontWeight: '600', color: on ? c.background : c.textSecondary }}>{d.dow}</Text>
            <Text style={{ fontSize: 19, fontWeight: '800', color: on ? c.background : c.textPrimary }}>{d.num}</Text>
            {d.free ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.success }} /> : <View style={{ height: 5 }} />}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export type SlotItem = { key: string; label: string; off?: boolean };

/** Prototype .slot2 grid, three per row. */
export function SlotGrid({ slots, active, onPick, bg }: { slots: SlotItem[]; active: string | null; onPick: (key: string) => void; bg?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14 }}>
      {slots.map(s => {
        const on = s.key === active;
        return (
          <Pressable
            key={s.key}
            disabled={s.off}
            onPress={() => onPick(s.key)}
            accessibilityRole="button"
            accessibilityLabel={s.off ? `${s.label}, taken` : s.label}
            style={{
              width: '31.5%',
              minHeight: 44,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? c.primaryStrong : s.off ? 'transparent' : bg ?? c.cardBg,
              borderWidth: s.off ? 1 : 0,
              borderColor: c.hairline,
            }}
            accessibilityState={{ selected: on, disabled: !!s.off }}
          >
            <Text style={{ fontSize: 14.5, fontWeight: '600', color: on ? '#fff' : s.off ? c.textTertiary : c.textPrimary, textDecorationLine: s.off ? 'line-through' : 'none' }}>
              {s.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Big round icon + headline block used by Confirmed / NoShow / Rate. */
export function Hero({ icon, color, title, sub }: { icon: React.ReactNode; color: string; title: string; sub?: string }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 30, paddingTop: 40, paddingBottom: 18 }}>
      <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: `${color}24`, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <Text style={[type.largeTitle, { color: c.textPrimary, textAlign: 'center', marginTop: 14, fontSize: 26 }]}>{title}</Text>
      {sub ? <Text style={{ color: c.textSecondary, fontSize: 15, marginTop: 6, textAlign: 'center', lineHeight: 21 }}>{sub}</Text> : null}
    </View>
  );
}

/** Bottom sheet used for pay (in-screen) with a handle and close button. */
export function BottomSheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={onClose} />
      <View style={{ backgroundColor: c.cardBg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: insets.bottom + 16 }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.surface2, alignSelf: 'center', marginTop: 8 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14 }}>
          <Text style={[type.title, { color: c.textPrimary }]}>{title}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
            <X size={16} color={c.textSecondary} />
          </Pressable>
        </View>
        {children}
      </View>
    </Modal>
  );
}

/** Rows of "label ... value" in a surface box (pay summary, refund summary). */
export function KeyValues({ rows, strong }: { rows: [string, string][]; strong?: string }) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 12, borderRadius: 18, backgroundColor: c.surface, paddingVertical: 8, paddingHorizontal: 14 }}>
      {rows.map(([a, b], k) => (
        <View key={a} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderTopWidth: k ? 0.5 : 0, borderTopColor: c.hairline }}>
          <Text style={{ fontSize: 14.5, color: c.textSecondary }}>{a}</Text>
          <Text style={{ fontSize: a === strong ? 17 : 14.5, fontWeight: a === strong ? '800' : '600', color: c.textPrimary, flexShrink: 1, textAlign: 'right' }}>{b}</Text>
        </View>
      ))}
    </View>
  );
}

/** Prototype `bkSteps`: "Step 1 of 2 · Choose a time" with two bars. */
export function StepBar({ step, label }: { step: 1 | 2; label: string }) {
  const c = useColors();
  return (
    <View
      accessible
      accessibilityLabel={`Step ${step} of 2: ${label}`}
      style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 10, gap: 6 }}
    >
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2].map(n => (
          <View key={n} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: n <= step ? c.primaryStrong : c.surface2 }} />
        ))}
      </View>
      <Text style={{ fontSize: 13, color: c.textSecondary }}>Step {step} of 2 · {label}</Text>
    </View>
  );
}

export type BookingStatusKind = 'ok' | 'wait' | 'no' | 'done';

/** Plain status chip: icon + word + colour, never colour alone. */
export function StatusChip({ kind, label }: { kind: BookingStatusKind; label: string }) {
  const c = useColors();
  const color = kind === 'ok' ? c.success : kind === 'wait' ? c.warning : kind === 'no' ? c.error : c.textSecondary;
  const Icon = kind === 'wait' ? Clock : kind === 'no' ? X : Check;
  return (
    <View
      accessible
      accessibilityLabel={`Status: ${label}`}
      style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: `${color}26` }}
    >
      <Icon size={14} color={color} strokeWidth={2.6} />
      <Text style={{ color: kind === 'wait' ? c.textPrimary : color, fontSize: 13, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

/** Prototype `bkRule`: a shield and the refund rule in plain words. */
export function RuleLine({ text, inset = 20 }: { text: string; inset?: number }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: inset, paddingVertical: 10, alignItems: 'flex-start' }}>
      <Shield size={18} color={c.success} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: c.textSecondary }}>{text}</Text>
    </View>
  );
}

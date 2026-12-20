import React from 'react';
import { Text, View } from 'react-native';
import { Check, Clock, X } from 'lucide-react-native';
import { chipFor, type ChipTone } from './bookingStatus';
import { useBookingTones } from './palette';

/** Prototype .bk-st: a plain word with an icon and a colour, never colour alone. */
export function StatusChip({ status, refunded, label, tone }: { status?: string; refunded?: boolean; label?: string; tone?: ChipTone }) {
  const t = useBookingTones();
  const spec = status ? chipFor(status, refunded) : { label: label ?? '', tone: tone ?? 'done' };
  const [fg, bg] = {
    ok: [t.okFg, t.okBg],
    wait: [t.waitFg, t.waitBg],
    no: [t.neutralFg, t.neutralBg],
    done: [t.neutralFg, t.neutralBg],
  }[spec.tone];
  const Icon = spec.tone === 'wait' ? Clock : spec.tone === 'no' ? X : Check;
  return (
    <View
      accessible
      accessibilityLabel={`Status: ${spec.label}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: bg, alignSelf: 'flex-start', flexShrink: 1 }}
    >
      <Icon size={14} color={fg} strokeWidth={2.6} />
      <Text style={{ color: fg, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>{spec.label}</Text>
    </View>
  );
}

import React from 'react';
import { Text, View } from 'react-native';
import { Check, Clock, X } from 'lucide-react-native';
import { useAppTheme } from '../../../context/ThemeContext';

export type ChipKind = 'ok' | 'wait' | 'no' | 'done';

/** Plain-word status with an icon and a colour, never colour alone. */
export function StatusChip({ kind, label }: { kind: ChipKind; label: string }) {
  const { colors: c, isDark } = useAppTheme();
  const tone = {
    ok: { bg: 'rgba(31,179,122,0.14)', fg: isDark ? '#5FD9A8' : '#0F6B49', Icon: Check },
    wait: { bg: 'rgba(255,159,10,0.16)', fg: isDark ? '#FFC266' : '#7A4E00', Icon: Clock },
    no: { bg: c.surface2, fg: c.textPrimary, Icon: X },
    done: { bg: c.surface2, fg: c.textPrimary, Icon: Check },
  }[kind];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: tone.bg }}>
      <tone.Icon size={14} color={tone.fg} strokeWidth={2.6} />
      <Text style={{ fontSize: 13, fontWeight: '600', color: tone.fg }}>{label}</Text>
    </View>
  );
}

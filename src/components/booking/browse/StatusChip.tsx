/** Prototype .bk-st: a plain word with an icon and a tint. Never colour alone. */
import React from 'react';
import { Text, View } from 'react-native';
import { Check, Clock, X } from 'lucide-react-native';
import { useAppTheme } from '../../../context/ThemeContext';

export type ChipKind = 'ok' | 'wait' | 'no' | 'done' | 'busy';

const LIGHT = {
  ok: ['rgba(31,179,122,0.14)', '#0F6B49'],
  wait: ['rgba(255,159,10,0.16)', '#7A4E00'],
} as const;
const DARK = {
  ok: ['rgba(31,179,122,0.22)', '#6EE7B7'],
  wait: ['rgba(255,159,10,0.22)', '#FFC56B'],
} as const;

export function StatusChip({ kind, label }: { kind: ChipKind; label: string }) {
  const { isDark, colors } = useAppTheme();
  const pal = isDark ? DARK : LIGHT;
  const [bg, fg] = kind === 'ok' || kind === 'wait' ? pal[kind] : [colors.surface2, colors.textPrimary];
  // 'busy' = under way (a Hope Wish being made): neutral, a clock, never a tick.
  const Icon = kind === 'wait' || kind === 'busy' ? Clock : kind === 'no' ? X : Check;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: bg, alignSelf: 'flex-start' }}
    >
      <Icon size={14} color={fg} strokeWidth={2.6} />
      <Text style={{ color: fg, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>{label}</Text>
    </View>
  );
}

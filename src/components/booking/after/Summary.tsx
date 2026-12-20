import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '../../../context/ThemeContext';

export type SummaryRow = { label: string; value: string; total?: boolean; color?: string };

/** Prototype .bk-sum: label on the left, value on the right, 44pt rows; the total row is larger. */
export function Summary({ rows }: { rows: SummaryRow[] }) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 12, borderRadius: 18, backgroundColor: c.cardBg, paddingHorizontal: 14, paddingVertical: 6 }}>
      {rows.map((r, k) => (
        <View key={r.label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 44, paddingVertical: 9, borderTopWidth: k ? 0.5 : 0, borderTopColor: c.hairline }}>
          <Text style={{ fontSize: 15, color: c.textSecondary }}>{r.label}</Text>
          <Text style={{ flexShrink: 1, textAlign: 'right', fontSize: r.total ? 18 : 15, fontWeight: r.total ? '800' : '600', color: r.color ?? c.textPrimary }}>{r.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** Prototype .bk-line: an icon and one calm sentence. */
export function NoteLine({ icon, text, color }: { icon: React.ReactNode; text: string; color?: string }) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 20, marginBottom: 12, flexDirection: 'row', gap: 8 }}>
      <View style={{ marginTop: 2 }}>{icon}</View>
      <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 20, color: color ?? c.textSecondary }}>{text}</Text>
    </View>
  );
}

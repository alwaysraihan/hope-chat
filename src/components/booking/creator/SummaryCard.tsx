import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '../../../context/ThemeContext';

export type SummaryLine = { label: string; value: string; strong?: boolean };

/** Label / value lines in one card (prototype bk-sum). */
export function SummaryCard({ lines }: { lines: SummaryLine[] }) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 14, borderRadius: 18, backgroundColor: c.cardBg, paddingHorizontal: 14, paddingVertical: 6 }}>
      {lines.map((l, i) => (
        <View
          key={l.label}
          accessible
          accessibilityLabel={`${l.label}: ${l.value}`}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hairline }}
        >
          <Text style={{ fontSize: 15, color: c.textSecondary }}>{l.label}</Text>
          <Text style={{ flex: 1, textAlign: 'right', fontSize: l.strong ? 18 : 15, fontWeight: l.strong ? '800' : '600', color: c.textPrimary }}>{l.value}</Text>
        </View>
      ))}
    </View>
  );
}

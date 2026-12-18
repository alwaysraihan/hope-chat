import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '../../../context/ThemeContext';

/** One timeline row (prototype BKSLOT): time column + coloured left rule. */
export function BkSlot({
  time,
  name,
  sub,
  status,
  color,
  now,
}: {
  time: string;
  name: string;
  sub?: string;
  status: string;
  color: string;
  now?: boolean;
}) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: now ? c.primaryTint : 'transparent' }}>
      <View style={{ width: 62 }}>
        <Text style={{ fontSize: 14.5, fontWeight: '700', color: c.textPrimary }}>{time}</Text>
        {sub ? <Text style={{ fontSize: 12, color: c.textSecondary }}>{sub}</Text> : null}
      </View>
      <View style={{ flex: 1, borderLeftWidth: 2.5, borderLeftColor: color, paddingLeft: 10 }}>
        <Text style={{ fontSize: 14.5, fontWeight: '700', color: c.textPrimary }}>{name}</Text>
        <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{status}</Text>
      </View>
    </View>
  );
}

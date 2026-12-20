import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '../../../context/ThemeContext';

export function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, borderRadius: 18, backgroundColor: c.cardBg, padding: 14 }}>
      <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{label}</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: c.textPrimary, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{value}</Text>
      {sub ? <Text style={{ fontSize: 12.5, color: c.textSecondary, marginTop: 1 }}>{sub}</Text> : null}
    </View>
  );
}

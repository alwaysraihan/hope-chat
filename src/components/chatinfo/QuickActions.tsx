import React from 'react';
import { Text, View } from 'react-native';
import { Pop, Press } from '../../ui/motion';
import { useColors } from '../../context/ThemeContext';

export type QuickAction = { id: string; label: string; icon: React.ReactNode; onPress: () => void; disabled?: boolean };

/** The most-used actions as round buttons at the top of chat info / group info. */
export default function QuickActions({ items }: { items: QuickAction[] }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 14, paddingTop: 16, paddingBottom: 4 }}>
      {items.map((q, i) => (
        <Pop key={q.id} i={i} style={{ flex: 1, maxWidth: 88 }}>
        <Press
          scale={0.9}
          feel="light"
          onPress={q.onPress}
          disabled={q.disabled}
          accessibilityRole="button"
          accessibilityLabel={q.label}
          accessibilityState={{ disabled: !!q.disabled }}
          style={{ alignItems: 'center', gap: 6, opacity: q.disabled ? 0.5 : 1 }}
        >
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: c.cardBg, alignItems: 'center', justifyContent: 'center' }}>
            {q.icon}
          </View>
          <Text style={{ fontSize: 12.5, fontWeight: '500', color: c.textPrimary }} numberOfLines={1}>{q.label}</Text>
        </Press>
        </Pop>
      ))}
    </View>
  );
}

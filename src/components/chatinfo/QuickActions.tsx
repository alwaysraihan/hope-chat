import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';

export type QuickAction = { id: string; label: string; icon: React.ReactNode; onPress: () => void; disabled?: boolean };

/** The most-used actions as round buttons at the top of chat info / group info. */
export default function QuickActions({ items }: { items: QuickAction[] }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 14, paddingTop: 16, paddingBottom: 4 }}>
      {items.map(q => (
        <Pressable
          key={q.id}
          onPress={q.onPress}
          disabled={q.disabled}
          accessibilityRole="button"
          accessibilityLabel={q.label}
          accessibilityState={{ disabled: !!q.disabled }}
          style={({ pressed }) => ({
            flex: 1,
            maxWidth: 88,
            alignItems: 'center',
            gap: 6,
            opacity: q.disabled ? 0.5 : pressed ? 0.6 : 1,
          })}
        >
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: c.cardBg, alignItems: 'center', justifyContent: 'center' }}>
            {q.icon}
          </View>
          <Text style={{ fontSize: 12.5, fontWeight: '500', color: c.textPrimary }} numberOfLines={1}>{q.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

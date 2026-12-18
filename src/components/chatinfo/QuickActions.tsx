import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';

export type QuickAction = { id: string; label: string; icon: React.ReactNode; onPress: () => void; disabled?: boolean };

/** The four most-used actions as buttons at the top of chat info / group info. */
export default function QuickActions({ items }: { items: QuickAction[] }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6 }}>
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
            minHeight: 64,
            backgroundColor: c.cardBg,
            borderRadius: 16,
            paddingTop: 12,
            paddingBottom: 10,
            alignItems: 'center',
            gap: 4,
            opacity: q.disabled ? 0.5 : pressed ? 0.8 : 1,
          })}
        >
          {q.icon}
          <Text style={{ fontSize: 12.5, fontWeight: '500', color: c.textPrimary }}>{q.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { haptic } from '../../ui/haptics';
import { useColors } from '../../context/ThemeContext';

export type QuickAction = { id: string; label: string; icon: React.ReactNode; onPress: () => void; disabled?: boolean };

/** The most-used actions as round buttons at the top of chat info / group info. They stay still: a touch only tints the circle. */
export default function QuickActions({ items }: { items: QuickAction[] }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 14, paddingTop: 16, paddingBottom: 4 }}>
      {items.map(q => (
        <Pressable
          key={q.id}
          onPress={() => { haptic('light'); q.onPress(); }}
          disabled={q.disabled}
          accessibilityRole="button"
          accessibilityLabel={q.label}
          accessibilityState={{ disabled: !!q.disabled }}
          style={{ flex: 1, maxWidth: 88, alignItems: 'center', gap: 6, opacity: q.disabled ? 0.5 : 1 }}
        >
          {({ pressed }) => (
            <>
              <View style={{ width: 54, height: 54, borderRadius: 27, overflow: 'hidden', backgroundColor: c.cardBg, alignItems: 'center', justifyContent: 'center' }}>
                {pressed ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.primaryTint }} /> : null}
                {q.icon}
              </View>
              <Text style={{ fontSize: 12.5, fontWeight: '500', color: c.textPrimary }} numberOfLines={1}>{q.label}</Text>
            </>
          )}
        </Pressable>
      ))}
    </View>
  );
}

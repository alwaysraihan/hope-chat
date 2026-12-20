import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../../context/ThemeContext';
import type { SlotItem } from '../caller/parts';

/** Three-per-row time buttons, 44pt high; the picked time is filled (white on primaryStrong). */
export function TimeGrid({ slots, active, onPick, bg }: { slots: SlotItem[]; active: string | null; onPick: (key: string) => void; bg?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14 }}>
      {slots.map(s => {
        const on = s.key === active;
        return (
          <Pressable
            key={s.key}
            disabled={s.off}
            onPress={() => onPick(s.key)}
            accessibilityRole="button"
            accessibilityLabel={s.off ? `${s.label}, taken` : s.label}
            accessibilityState={{ selected: on, disabled: !!s.off }}
            style={{ width: '31.5%', height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primaryStrong : s.off ? 'transparent' : bg ?? c.cardBg, borderWidth: s.off ? 1 : 0, borderColor: c.hairline }}
          >
            <Text style={{ fontSize: 14.5, fontWeight: '600', color: on ? '#fff' : s.off ? c.textTertiary : c.textPrimary, textDecorationLine: s.off ? 'line-through' : 'none' }}>{s.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

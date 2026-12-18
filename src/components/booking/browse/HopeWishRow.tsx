/** Prototype: Hope Wish as one quiet row at the bottom of the list. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight, Gift } from 'lucide-react-native';
import { useColors } from '../../../context/ThemeContext';

export function HopeWishRow({ active, onPress }: { active: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={active ? 'Hope Wish. Showing creators who offer it. Tap to show everyone' : 'Hope Wish. Ask a creator for a personal video message'}
      style={({ pressed }) => ({ marginHorizontal: 14, marginTop: 12, borderRadius: 20, backgroundColor: pressed ? c.surface2 : c.cardBg, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 64 })}
    >
      <Gift size={20} color={c.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15.5, fontWeight: '700', color: c.textPrimary }}>Hope Wish</Text>
        <Text style={{ fontSize: 13.5, color: c.textSecondary }}>{active ? 'Showing creators who offer it. Tap to show everyone' : 'Ask a creator for a personal video message'}</Text>
      </View>
      <ChevronRight size={18} color={c.textSecondary} />
    </Pressable>
  );
}

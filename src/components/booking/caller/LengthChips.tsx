/** Prototype `.bk-len`: call length chips, each with its price. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../../context/ThemeContext';
import { DURATION_OPTIONS } from './useBookingSlots';

export function LengthChips({ active, priceText, onPick }: {
  active: number | null;
  /** Local-currency price for a length, or null when the creator doesn't offer it. */
  priceText: (minutes: number) => string | null;
  onPick: (minutes: number) => void;
}) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 14 }}>
      {DURATION_OPTIONS.map(o => {
        const price = priceText(o.minutes);
        if (price == null) return null;
        const on = active === o.minutes;
        return (
          <Pressable
            key={o.minutes}
            onPress={() => onPick(o.minutes)}
            accessibilityRole="button"
            accessibilityLabel={`${o.label}, ${price}`}
            accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 56, borderRadius: 16, backgroundColor: c.cardBg, paddingVertical: 10, alignItems: 'center', borderWidth: 2.5, borderColor: on ? c.primaryStrong : 'transparent' }}
          >
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }}>{o.label}</Text>
            <Text style={{ fontSize: 12.5, color: c.textSecondary, marginTop: 1 }}>{price}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

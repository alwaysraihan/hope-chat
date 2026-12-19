import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { CheckCircle } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';

/** shcadded: stays until the user acts or dismisses (no timer). Render at the bottom of the thread. */
export default function AddedToCartToast({ message, onViewCart, onUndo, onDismiss }: { message: string; onViewCart: () => void; onUndo: () => void; onDismiss: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const btn = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 10, justifyContent: 'center' }}>
      <Text style={{ color: c.primary, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 72, borderRadius: 16, backgroundColor: c.textPrimary, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 4 }}>
      <CheckCircle size={18} color={c.success} />
      <Text style={{ flex: 1, color: c.background, marginLeft: 8, fontWeight: '600' }} numberOfLines={2}>{message}</Text>
      {btn('View cart', onViewCart)}
      {btn('Undo', onUndo)}
      <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.background, fontSize: 18 }}>×</Text>
      </Pressable>
    </View>
  );
}

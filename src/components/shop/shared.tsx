import React from 'react';
import { Image, Modal, Pressable, Text, View, ScrollView } from 'react-native';
import { X, Package } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';
import { radius, type } from '../../ui';

export const tk = (n: number) => `৳${n.toLocaleString('en-US')}`;

export function Thumb({ uri, size = 56 }: { uri?: string | null; size?: number }) {
  const c = useColors();
  return uri ? (
    <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: c.surface2 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Package size={size / 2.4} color={c.textTertiary} />
    </View>
  );
}

/** Bottom sheet used by every shop sheet (header with a 44pt close button, scrolling body, pinned footer). */
export function ShopSheet({ visible, title, onClose, children, footer }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '88%', paddingBottom: insets.bottom + 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 6, minHeight: 56 }}>
          <Text accessibilityRole="header" style={[type.title, { flex: 1, color: c.textPrimary }]} numberOfLines={2}>{title}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <X size={22} color={c.textPrimary} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}>{children}</ScrollView>
        {footer ? <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 8 }}>{footer}</View> : null}
      </View>
    </Modal>
  );
}

/** Quantity stepper with 44pt buttons. */
export function Stepper({ value, onChange, min = 0, max = 99, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  const c = useColors();
  const b = (t: string, d: number, dis: boolean, l: string) => (
    <Pressable onPress={() => onChange(value + d)} disabled={dis} accessibilityRole="button" accessibilityLabel={`${l} ${label}`}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: dis ? 0.35 : 1 }}>
      <Text style={{ fontSize: 22, color: c.textPrimary, fontWeight: '600' }}>{t}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface2, borderRadius: 22 }} accessibilityRole="adjustable" accessibilityValue={{ text: `${value}` }}>
      {b('−', -1, value <= min, 'Decrease')}
      <Text style={{ minWidth: 24, textAlign: 'center', fontWeight: '700', color: c.textPrimary }}>{value}</Text>
      {b('+', 1, value >= max, 'Increase')}
    </View>
  );
}

export function TextLink({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={{ color: danger ? c.error : c.primaryStrong, fontWeight: '600', fontSize: 14.5, textDecorationLine: 'underline' }}>{label}</Text>
    </Pressable>
  );
}

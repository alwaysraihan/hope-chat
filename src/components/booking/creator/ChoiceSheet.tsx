import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../../context/ThemeContext';
import { radius } from '../../../ui';

export type Choice<T> = { value: T; label: string };

/** Bottom sheet that picks one value from a short list. */
export function ChoiceSheet<T extends string | number>({
  visible,
  title,
  hint,
  options,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  /** What callers will see for the chosen rule. */
  hint?: string;
  options: Choice<T>[];
  selected: T;
  onSelect: (v: T) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={onClose} accessible={false}>
        <Pressable
          accessible={false}
          onAccessibilityEscape={onClose}
          onPress={() => undefined}
          style={{ backgroundColor: c.cardBg, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, paddingBottom: insets.bottom + 12 }}
        >
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.surface2, marginTop: 8 }} />
          <Text style={{ fontSize: 17, fontWeight: '700', color: c.textPrimary, paddingHorizontal: 20, paddingTop: 14 }}>{title}</Text>
          {hint ? <Text style={{ fontSize: 13, color: c.textSecondary, paddingHorizontal: 20, paddingTop: 2, paddingBottom: 6 }}>{hint}</Text> : null}
          {options.map(o => (
            <Pressable
              key={String(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: o.value === selected }}
              onPress={() => {
                onSelect(o.value);
                onClose();
              }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, minHeight: 50, backgroundColor: pressed ? c.surface : 'transparent' })}
            >
              <Text style={{ flex: 1, fontSize: 16, color: c.textPrimary, fontWeight: o.value === selected ? '700' : '400' }}>{o.label}</Text>
              {o.value === selected ? <Check size={20} color={c.primary} /> : null}
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

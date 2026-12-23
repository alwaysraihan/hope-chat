import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../../context/ThemeContext';
import { Button, radius } from '../../../ui';

/** Add / remove days off as dates ("2026-03-30" or "2026-03-30 to 2026-03-31"): the server needs real dates to close the slots. */
export function DaysOffSheet({
  visible,
  days,
  onChange,
  onClose,
}: {
  visible: boolean;
  days: string[];
  onChange: (days: string[]) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const add = () => {
    const t = text.trim();
    if (t && !days.includes(t)) onChange([...days, t]);
    setText('');
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={onClose} accessible={false}>
          <Pressable
            accessible={false}
            onAccessibilityEscape={onClose}
            onPress={() => undefined}
            style={{ backgroundColor: c.cardBg, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, padding: 20, paddingBottom: insets.bottom + 16 }}
          >
            <Text style={{ fontSize: 17, fontWeight: '700', color: c.textPrimary }}>Days off</Text>
            <Text style={{ fontSize: 13, color: c.textSecondary, marginTop: 2, marginBottom: 12 }}>Callers see these days as closed. Booked calls stay as they are.</Text>
            {days.map(d => (
              <View key={d} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
                <Text style={{ flex: 1, fontSize: 15.5, color: c.textPrimary }}>{d}</Text>
                <Pressable onPress={() => onChange(days.filter(x => x !== d))} hitSlop={10} accessibilityLabel={`Remove ${d}`}>
                  <X size={18} color={c.textTertiary} />
                </Pressable>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <TextInput
                value={text}
                onChangeText={setText}
                onSubmitEditing={add}
                placeholder="2026-03-30 to 2026-03-31"
                placeholderTextColor={c.textTertiary}
                returnKeyType="done"
                style={{ flex: 1, height: 44, borderRadius: radius.md, backgroundColor: c.surface, paddingHorizontal: 12, color: c.textPrimary, fontSize: 15 }}
              />
              <Button title="Add" size="md" onPress={add} />
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

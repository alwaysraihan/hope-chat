import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';

/** Shared bottom sheet shell for the Phase 6 sheets (scrim tap closes, title is a header for screen readers). */
export default function SheetFrame({
  visible,
  title,
  onClose,
  children,
  scroll,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  scroll?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} accessibilityViewIsModal>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10, paddingBottom: insets.bottom + 16, maxHeight: '85%' }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.hairline, alignSelf: 'center', marginBottom: 12 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8, marginBottom: 4 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: 18, fontWeight: '800', color: c.textPrimary }}>
            {title}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <X size={20} color={c.textPrimary} />
          </Pressable>
        </View>
        {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView> : children}
      </View>
    </Modal>
  );
}

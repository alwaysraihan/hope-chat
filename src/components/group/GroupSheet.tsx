import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../hooks/useColors';
import { Button, type } from '../../ui';

/** Bottom sheet used by every grp* sheet state (title, body, stacked actions). */
export function GroupSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,8,12,0.5)' }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: insets.bottom + 12, paddingTop: 8 }}>
        <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: c.hairline, marginBottom: 8 }} />
        {children}
      </View>
    </Modal>
  );
}

export function SheetTitle({ title, body }: { title: string; body?: string }) {
  const c = useColors();
  return (
    <View style={{ paddingHorizontal: 22, paddingBottom: 8 }}>
      <Text style={[type.headline, { color: c.textPrimary }]} accessibilityRole="header">{title}</Text>
      {body ? <Text style={[type.sub, { color: c.textSecondary, marginTop: 4 }]}>{body}</Text> : null}
    </View>
  );
}

export function SheetButtons({ primary, secondary, danger }: {
  primary?: { title: string; onPress: () => void; loading?: boolean };
  secondary?: { title: string; onPress: () => void };
  /** Use a red primary (destructive confirm). */
  danger?: boolean;
}) {
  return (
    <View style={{ paddingHorizontal: 16, gap: 6, marginTop: 8 }}>
      {primary ? <Button title={primary.title} onPress={primary.onPress} loading={primary.loading} variant={danger ? 'danger' : 'primary'} /> : null}
      {secondary ? <Button title={secondary.title} onPress={secondary.onPress} variant="plain" /> : null}
    </View>
  );
}

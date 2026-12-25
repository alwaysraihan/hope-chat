import React from 'react';
import SheetModal, { SheetHandle, SheetScrollView } from '../../ui/SheetModal';
import { skipWhileClosed } from '../../ui/skipWhileClosed';
import { Text, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';

/** Shared bottom sheet shell for the Phase 6 sheets (scrim tap closes, title is a header for screen readers). */
function SheetFrame({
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
    <SheetModal visible={visible} onClose={onClose}>
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10, paddingBottom: insets.bottom + 16, maxHeight: '85%' }}>
        <SheetHandle style={{ marginBottom: 12 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 20, minHeight: 44, marginBottom: 4 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: 18, fontWeight: '800', color: c.textPrimary }}>
            {title}
          </Text>
        </View>
        {scroll ? <SheetScrollView keyboardShouldPersistTaps="handled">{children}</SheetScrollView> : children}
      </View>
    </SheetModal>
  );
}

export default React.memo(SheetFrame, skipWhileClosed);

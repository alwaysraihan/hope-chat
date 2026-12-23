import React from 'react';
import { Modal, Pressable, StyleSheet } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { skipWhileClosed } from './skipWhileClosed';
import Animated, { Easing, SlideInDown } from 'react-native-reanimated';

const RISE = SlideInDown.duration(280).easing(Easing.out(Easing.cubic));

/**
 * Shell for every bottom sheet. The dim covers the whole screen, behind the sheet too, so rounded
 * corners never show the bright page. The dim fades while only the sheet slides, and the sheet
 * stays above the keyboard.
 */
function SheetModal({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} accessibilityViewIsModal statusBarTranslucent navigationBarTranslucent>
      {/* Hidden from screen readers: it spans the screen and would cover the sheet's own buttons.
          They leave with the escape gesture (iOS) or Back (Android). */}
      <Pressable style={[StyleSheet.absoluteFill, styles.dim]} onPress={onClose} accessible={false} importantForAccessibility="no" />
      <KeyboardAvoidingView behavior="padding" style={styles.fill} pointerEvents="box-none">
        <Animated.View entering={RISE} style={styles.dock} pointerEvents="box-none" onAccessibilityEscape={onClose}>{children}</Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default React.memo(SheetModal, skipWhileClosed);

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(0,0,0,0.45)' },
  fill: { flex: 1 },
  dock: { flex: 1, justifyContent: 'flex-end' },
});

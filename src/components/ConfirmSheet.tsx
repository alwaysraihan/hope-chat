import React, { useMemo } from 'react';
import SheetModal, { SheetHandle } from '../ui/SheetModal';
import { StyleSheet, Text, View } from 'react-native';
import { Press } from '../ui/motion';
import { AppColors, useAppTheme } from '../context/ThemeContext';

type Props = {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

const ConfirmSheet: React.FC<Props> = ({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive,
  onConfirm,
  onCancel,
}) => {
  const { colors } = useAppTheme();
  const styles = useMemo(() => stylesFunc(colors), [colors]);

  return (
    <SheetModal visible={visible} onClose={onCancel}>
      <View style={styles.sheet}>
          <SheetHandle style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}

          <Press
            feel="light"
            style={[styles.confirmBtn, destructive && styles.confirmBtnDestructive]}
            onPress={onConfirm}
          >
            <Text
              style={[
                styles.confirmText,
                destructive && styles.confirmTextDestructive,
              ]}
            >
              {confirmLabel}
            </Text>
          </Press>

          <Press
            style={styles.cancelBtn}
            onPress={onCancel}
          >
            <Text style={styles.cancelText}>{cancelLabel}</Text>
          </Press>
      </View>
    </SheetModal>
  );
};

const stylesFunc = (colorss: AppColors) =>
  StyleSheet.create({
    sheet: {
      backgroundColor: colorss.cardBg,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 32,
      alignItems: 'center',
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colorss.border,
      marginBottom: 18,
    },
    title: {
      fontSize: 17,
      fontWeight: '700',
      color: colorss.textPrimary,
      textAlign: 'center',
      marginBottom: 6,
    },
    message: {
      fontSize: 14,
      color: colorss.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: 22,
    },
    confirmBtn: {
      alignSelf: 'stretch',
      backgroundColor: colorss.accent,
      borderRadius: 26,
      paddingVertical: 15,
      alignItems: 'center',
      marginBottom: 10,
    },
    confirmBtnDestructive: {
      backgroundColor: colorss.error,
    },
    confirmText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
    },
    confirmTextDestructive: {
      color: '#FFFFFF',
    },
    cancelBtn: {
      alignSelf: 'stretch',
      borderRadius: 26,
      paddingVertical: 15,
      alignItems: 'center',
      backgroundColor: colorss.surface,
    },
    cancelText: {
      color: colorss.textPrimary,
      fontSize: 16,
      fontWeight: '600',
    },
  });

export default ConfirmSheet;

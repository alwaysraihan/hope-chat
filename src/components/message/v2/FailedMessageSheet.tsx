import React, { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { RotateCw, Trash2 } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../../context/ThemeContext';

export interface FailedMessageSheetProps {
  visible: boolean;
  /** Name of the other person (or group); falls back to neutral wording. */
  peerName?: string | null;
  onClose: () => void;
  onRetry: () => void;
  onDelete: () => void;
  /** The server refused this message and a retry cannot work: no "Try again", the reason is shown instead. */
  blockedReason?: string | null;
}

/** Prototype `msgfailedsheet`: Try again / Delete message / Cancel. */
const FailedMessageSheet: React.FC<FailedMessageSheetProps> = ({
  visible,
  peerName,
  onClose,
  onRetry,
  onDelete,
  blockedReason,
}) => {
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const s = useMemo(
    () =>
      StyleSheet.create({
        backdrop: { flex: 1, backgroundColor: 'rgba(8,8,12,0.5)', justifyContent: 'flex-end' },
        sheet: {
          backgroundColor: colors.cardBg,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingTop: 10,
          paddingBottom: Math.max(bottom, 16) + 8,
        },
        grabber: {
          alignSelf: 'center',
          width: 36,
          height: 5,
          borderRadius: 3,
          backgroundColor: colors.surface2,
          marginBottom: 14,
        },
        title: { fontSize: 17, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' },
        body: {
          fontSize: 14,
          lineHeight: 20,
          color: colors.textSecondary,
          paddingHorizontal: 24,
          paddingTop: 6,
          paddingBottom: 12,
        },
        row: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          minHeight: 56,
          paddingHorizontal: 20,
        },
        tile: {
          width: 36,
          height: 36,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
        },
        rowText: { fontSize: 16, fontWeight: '600', color: colors.textPrimary },
        cancel: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
        cancelText: { fontSize: 16, fontWeight: '600', color: colors.textSecondary },
      }),
    [colors, bottom],
  );

  const who = peerName ? peerName : 'them';
  const danger = colors.error;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={s.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
      >
        <Pressable style={s.sheet} onPress={() => {}} accessible={false}>
          <View style={s.grabber} />
          <Text style={s.title} accessibilityRole="header">
            Message not sent
          </Text>
          <Text style={s.body}>
            {blockedReason
              ? `${blockedReason}. Your message did not reach ${who}, and trying again will not work.`
              : `Your message is saved here and has not reached ${who}.`}
          </Text>
          {blockedReason ? null : (
          <Pressable
            style={s.row}
            accessibilityRole="button"
            accessibilityLabel="Try again"
            onPress={() => {
              onClose();
              onRetry();
            }}
          >
            <View style={[s.tile, { backgroundColor: colors.success + '24' }]}>
              <RotateCw size={20} color={colors.success} />
            </View>
            <Text style={s.rowText}>Try again</Text>
          </Pressable>
          )}
          <Pressable
            style={s.row}
            accessibilityRole="button"
            accessibilityLabel="Delete message"
            onPress={() => {
              onClose();
              onDelete();
            }}
          >
            <View style={[s.tile, { backgroundColor: danger + '24' }]}>
              <Trash2 size={20} color={danger} />
            </View>
            <Text style={[s.rowText, { color: danger }]}>Delete message</Text>
          </Pressable>
          <Pressable
            style={s.cancel}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
          >
            <Text style={s.cancelText}>Cancel</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export default FailedMessageSheet;

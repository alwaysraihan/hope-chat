import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Ban, Flag, Unlock } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Group, Row } from '../../ui';

/**
 * Block and Report as two separate choices in one sheet, so nobody reports by
 * accident. Reporting says only what is really sent today: the report goes to
 * HopeChat for review. Chat messages are NOT attached yet (see reportAbuse.ts:
 * the report carries the person and chat id only).
 */
export default function BlockReportSheet({
  visible,
  name,
  isBlocked,
  onBlock,
  onReport,
  onClose,
}: {
  visible: boolean;
  name: string;
  isBlocked: boolean;
  onBlock: () => void;
  onReport: () => void;
  onClose: () => void;
}) {
  const c = useColors();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} accessibilityViewIsModal>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10, paddingBottom: 28 }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.hairline, alignSelf: 'center', marginBottom: 12 }} />
        <Text accessibilityRole="header" style={{ textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.textPrimary, marginBottom: 10 }} numberOfLines={1}>
          {name}
        </Text>
        <Group>
          <Row
            first
            icon={isBlocked ? <Unlock size={18} color="#fff" /> : <Ban size={18} color="#fff" />}
            iconBg={c.error}
            title={isBlocked ? 'Unblock' : 'Block'}
            subtitle={isBlocked ? `Allow messages and calls from ${name}` : `No messages or calls from ${name}`}
            destructive
            chevron={false}
            onPress={onBlock}
          />
          <Row
            icon={<Flag size={18} color="#fff" />}
            iconBg={c.error}
            title="Report"
            subtitle="Sends a report to HopeChat to review"
            destructive
            chevron={false}
            onPress={onReport}
          />
        </Group>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 8 }}
        >
          <Text style={{ color: c.textSecondary, fontWeight: '600', fontSize: 16 }}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

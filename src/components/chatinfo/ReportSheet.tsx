import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Check, Flag } from 'lucide-react-native';
import SheetModal from '../../ui/SheetModal';
import { useColors } from '../../context/ThemeContext';
import { Group, Row } from '../../ui';
import { REPORT_REASONS } from '../../services/reportAbuse';

/**
 * Report on its own sheet (not the Block sheet): pick a reason, optionally also
 * block, then send. The report goes to HopeChat for review; chat messages are
 * NOT attached (only the person and chat id), and we say so.
 */
export default function ReportSheet({
  visible,
  name,
  canBlock,
  submitting,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  name: string;
  canBlock: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (reason: string, alsoBlock: boolean) => void;
}) {
  const c = useColors();
  const [reason, setReason] = useState<string | null>(null);
  const [alsoBlock, setAlsoBlock] = useState(false);
  const disabled = !reason || submitting;
  return (
    <SheetModal visible={visible} onClose={onClose}>
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10, paddingBottom: 28, maxHeight: '88%' }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.hairline, alignSelf: 'center', marginBottom: 12 }} />
        <Text accessibilityRole="header" style={{ textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>
          {`Report ${name}`}
        </Text>
        <Text style={{ textAlign: 'center', fontSize: 13, color: c.textSecondary, marginTop: 4, marginBottom: 10, paddingHorizontal: 24 }}>
          Why are you reporting? HopeChat reviews it. Messages are not attached to the report.
        </Text>
        <ScrollView>
          <Group>
            {REPORT_REASONS.map((r, i) => {
              const on = reason === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setReason(r)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.hairline }}
                >
                  <Text style={{ color: c.textPrimary, fontSize: 16 }}>{r}</Text>
                  {on ? <Check size={18} color={c.primaryStrong} strokeWidth={3} /> : null}
                </Pressable>
              );
            })}
          </Group>
          {canBlock ? (
            <Group style={{ marginTop: 12 }}>
              <Row
                first
                title={`Also block ${name}`}
                subtitle="No messages or calls from them"
                toggle={{ value: alsoBlock, onChange: setAlsoBlock }}
              />
            </Group>
          ) : null}
        </ScrollView>
        <Pressable
          onPress={() => { if (!disabled && reason) onSubmit(reason, alsoBlock && canBlock); }}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          style={{ minHeight: 48, borderRadius: 14, marginHorizontal: 16, marginTop: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: disabled ? c.surface2 : c.error }}
        >
          <Flag size={16} color={disabled ? c.textSecondary : '#fff'} />
          <Text style={{ color: disabled ? c.textSecondary : '#fff', fontWeight: '700', fontSize: 16 }}>
            {submitting ? 'Sending…' : 'Send report'}
          </Text>
        </Pressable>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cancel" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 4 }}>
          <Text style={{ color: c.textSecondary, fontWeight: '600', fontSize: 16 }}>Cancel</Text>
        </Pressable>
      </View>
    </SheetModal>
  );
}

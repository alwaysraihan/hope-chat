import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Group } from '../../ui';
import RadioRow from './RadioRow';
import SheetFrame from './SheetFrame';
import { formatWhen, reminderQuickTimes } from '../../services/v2/interactive';
import { useColors } from '../../context/ThemeContext';

/** "Remind me": specific times as radio rows, the button repeats the time, and a note that nobody in the chat is told. */
export default function ReminderSheet({ visible, preview, onClose, onPick }: { visible: boolean; preview: string; onClose: () => void; onPick: (at: number) => void }) {
  const c = useColors();
  const [sel, setSel] = useState<string | null>(null);
  const times = reminderQuickTimes();
  const chosen = times.find(t => t.key === sel) ?? times[0];
  return (
    <SheetFrame visible={visible} title="Remind me" onClose={onClose}>
      <View style={{ marginHorizontal: 14, marginBottom: 10, borderRadius: 16, backgroundColor: c.surface2, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Text numberOfLines={2} style={{ color: c.textSecondary, fontSize: 14 }}>{preview}</Text>
      </View>
      <Group>
        {times.map((t, i) => (
          <RadioRow key={t.key} first={i === 0} title={t.label} subtitle={formatWhen(t.at)} on={chosen?.key === t.key} onPress={() => setSel(t.key)} />
        ))}
      </Group>
      {chosen ? (
        <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
          <Button title={`Remind me ${formatWhen(chosen.at)}`} onPress={() => onPick(chosen.at)} />
        </View>
      ) : null}
      <Text style={{ textAlign: 'center', marginHorizontal: 30, marginTop: 10, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>
        Private to you. Nobody in the chat is told. The notification names the chat, not the message.
      </Text>
    </SheetFrame>
  );
}

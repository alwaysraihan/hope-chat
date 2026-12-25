import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { CalendarClock } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Group, Row } from '../../ui';
import { DatePickerSheet } from '../DatePickerSheet';
import RadioRow from './RadioRow';
import SheetFrame from './SheetFrame';
import { skipWhileClosed } from '../../ui/skipWhileClosed';
import { SCHEDULE_NOTE, formatWhen, scheduleQuickTimes } from '../../services/v2/interactive';

const SLOTS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

/** "Send later": long-press Send. Quick times as radio rows, the button repeats the exact time. The note says plainly it sends from this phone. */
function SchedulePicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (at: number) => void }) {
  const c = useColors();
  const [custom, setCustom] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const times = scheduleQuickTimes();
  const chosen = times.find(t => t.key === sel) ?? times[0];
  return (
    <>
      <SheetFrame visible={visible && !custom} title="Send later" onClose={onClose}>
        <Group>
          {times.map((t, i) => (
            <RadioRow key={t.key} first={i === 0} title={t.label} subtitle={formatWhen(t.at)} on={chosen?.key === t.key} onPress={() => setSel(t.key)} />
          ))}
          <Row first={times.length === 0} title="Pick Date and Time" onPress={() => setCustom(true)} icon={<CalendarClock size={18} color={c.textPrimary} />} />
        </Group>
        <Text style={{ marginHorizontal: 30, marginTop: 10, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>{SCHEDULE_NOTE}</Text>
        {chosen ? (
          <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
            <Button title={`Schedule for ${formatWhen(chosen.at)}`} onPress={() => onPick(chosen.at)} />
          </View>
        ) : null}
      </SheetFrame>
      <DatePickerSheet
        visible={visible && custom}
        mode="datetime"
        availableSlots={SLOTS}
        onClose={() => setCustom(false)}
        onConfirm={({ date, time }) => {
          const d = new Date(date);
          const [h, m] = (time ?? '09:00').split(':').map(Number);
          d.setHours(h, m, 0, 0);
          setCustom(false);
          if (d.getTime() > Date.now()) onPick(d.getTime());
        }}
      />
    </>
  );
}

export default React.memo(SchedulePicker, skipWhileClosed);

import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CalendarClock, Pencil, Send, Trash2 } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useColors } from '../context/ThemeContext';
import { Avatar, Button, EmptyState, Group, NavHeader, Row, SectionLabel } from '../ui';
import { Dialog } from '../components/AppDialog';
import { Toast } from '../components/Toast';
import SchedulePicker from '../components/interactive/SchedulePicker';
import SheetFrame from '../components/interactive/SheetFrame';
import {
  SCHEDULE_NOTE, ScheduledMessage, formatWhen, listScheduled, removeScheduled, sendScheduledNow, updateScheduled,
} from '../services/v2/interactive';

/** Everything waiting to send, in time order. Each row: edit text, change time, send now, delete. Empty state explains how. */
export default function ScheduledMessagesScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const [items, setItems] = useState<ScheduledMessage[]>([]);
  const [retime, setRetime] = useState<ScheduledMessage | null>(null);
  const [edit, setEdit] = useState<ScheduledMessage | null>(null);
  const [draft, setDraft] = useState('');
  const [selId, setSelId] = useState<string | null>(null);
  const refresh = () => setItems(listScheduled());
  useFocusEffect(useCallback(() => { refresh(); }, []));

  const sel = items.find(m => m.id === selId) ?? items[0];
  const dayOf = (at: number) => new Date(at).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  const days = items.reduce<{ day: string; list: ScheduledMessage[] }[]>((acc, m) => {
    const d = dayOf(m.sendAt);
    const last = acc[acc.length - 1];
    if (last && last.day === d) last.list.push(m); else acc.push({ day: d, list: [m] });
    return acc;
  }, []);
  const sendNow = async (m: ScheduledMessage) => { (await sendScheduledNow(m)) ? Toast.success('Sent') : Toast.error('Could not send. It stays scheduled.'); refresh(); };
  const confirmDelete = (m: ScheduledMessage) =>
    Dialog.alert('Delete this message?', `It will not be sent to ${m.chatName}.`, [
      { text: 'Delete', style: 'destructive', onPress: () => { removeScheduled(m.id); refresh(); } },
      { text: 'Cancel', style: 'cancel' },
    ]);
  const pill = (label: string, icon: React.ReactNode, onPress: () => void, color: string) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} the selected message`} style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      {icon}
      <Text style={{ color, fontWeight: '700', fontSize: 14.5 }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Scheduled" onBack={() => navigation.goBack()} />
      <ScrollView>
        {items.length === 0 ? (
          <EmptyState icon={<CalendarClock size={40} color={c.textSecondary} />} title="Nothing scheduled" body="Long-press Send in a chat and pick a time. Your message waits here until it goes." />
        ) : (
          <>
            {days.map(g => (
              <React.Fragment key={g.day}>
                <SectionLabel>{g.day}</SectionLabel>
                <Group>
                  {g.list.map((m, i) => (
                    <View key={m.id} style={{ backgroundColor: sel?.id === m.id ? c.primaryTint : 'transparent' }}>
                      <Row first={i === 0} icon={<Avatar name={m.chatName} size={32} />} title={m.chatName} subtitle={m.text} value={formatWhen(m.sendAt).replace(/^.*, /, '')} chevron={false} onPress={() => setSelId(m.id)} />
                    </View>
                  ))}
                </Group>
              </React.Fragment>
            ))}
            {sel ? (
              <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 14, marginTop: 14 }}>
                {pill('Edit', <Pencil size={16} color={c.textPrimary} />, () => { setDraft(sel.text); setEdit(sel); }, c.textPrimary)}
                {pill('Send now', <Send size={16} color={c.textPrimary} />, () => void sendNow(sel), c.textPrimary)}
                {pill('Delete', <Trash2 size={16} color={c.error} />, () => confirmDelete(sel), c.error)}
              </View>
            ) : null}
          </>
        )}
        <Text style={{ marginHorizontal: 30, marginTop: 14, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>{SCHEDULE_NOTE}</Text>
      </ScrollView>
      <SchedulePicker visible={!!retime} onClose={() => setRetime(null)} onPick={at => { if (retime) updateScheduled(retime.id, { sendAt: at }); setRetime(null); refresh(); }} />
      <SheetFrame visible={!!edit} title="Edit message" onClose={() => setEdit(null)}>
        <TextInput value={draft} onChangeText={setDraft} multiline accessibilityLabel="Message text" placeholderTextColor={c.placeholder} style={{ marginHorizontal: 14, minHeight: 90, borderRadius: 14, padding: 14, backgroundColor: c.cardBg, color: c.textPrimary, fontSize: 16 }} />
        <Group style={{ marginTop: 10 }}>
          <Row first title="Change time" value={edit ? formatWhen(edit.sendAt) : ''} onPress={() => { const m = edit; setEdit(null); setRetime(m); }} />
        </Group>
        <View style={{ padding: 14 }}>
          <Button title="Save" disabled={!draft.trim()} onPress={() => { if (edit) updateScheduled(edit.id, { text: draft.trim() }); setEdit(null); refresh(); }} />
        </View>
      </SheetFrame>
    </View>
  );
}

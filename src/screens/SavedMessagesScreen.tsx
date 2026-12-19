import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Bookmark, Lock } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useColors } from '../context/ThemeContext';
import { ChipRow, EmptyState, Group, NavHeader, Row, SectionLabel } from '../ui';
import {
  Reminder, SavedMessage, completeReminder, formatWhen, listReminders, listSaved, restoreSaved, snoozeReminder, syncReminders, syncSaved, unsaveMessage,
} from '../services/v2/interactive';

const FILTERS = [{ key: 'all', label: 'All' }, { key: 'text', label: 'Text' }, { key: 'photo', label: 'Photos' }, { key: 'link', label: 'Links' }];

/** A private space only you can see. Tap an item to jump back to it. Remove is one tap with Undo. Reminders sit below. */
export default function SavedMessagesScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const [items, setItems] = useState<SavedMessage[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [filter, setFilter] = useState('all');
  const [undo, setUndo] = useState<SavedMessage | null>(null);
  const refresh = () => { setItems(listSaved()); setReminders(listReminders().filter(r => !r.doneAt)); };
  useFocusEffect(useCallback(() => {
    refresh();
    let live = true;
    Promise.all([syncSaved(), syncReminders()]).then(() => { if (live) refresh(); });
    return () => { live = false; };
  }, []));
  const shown = items.filter(i => filter === 'all' || i.kind === filter);

  const open = (m: SavedMessage) => navigation.navigate({ name: 'Inbox', params: { jumpToMessageId: m.messageId, chatId: m.chatId }, merge: true });
  const remove = (m: SavedMessage) => { unsaveMessage(m.chatId, m.messageId); setUndo(m); refresh(); };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Saved" onBack={() => navigation.goBack()} />
      <ScrollView>
        <ChipRow items={FILTERS} active={filter} onChange={setFilter} />
        {shown.length === 0 ? (
          <EmptyState icon={<Bookmark size={40} color={c.textSecondary} />} title="Nothing saved" body="Long-press a message and choose Save. Saved messages stay on this phone and only you can see them." />
        ) : (
          <>
            <SectionLabel>{`Saved by you · ${shown.length} ${shown.length === 1 ? 'item' : 'items'}`}</SectionLabel>
            <Group>
              {shown.map((m, i) => (
                <Pressable key={m.id} onPress={() => open(m)} accessibilityRole="button" accessibilityLabel={`${m.text || m.kind}, from ${m.sender} in ${m.chatName}`} style={{ minHeight: 68, paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: i ? 0.5 : 0, borderColor: c.hairline }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ color: c.textSecondary, fontSize: 12.5, flex: 1 }} numberOfLines={1}>{`From ${m.sender} · ${m.chatName}`}</Text>
                    <Pressable onPress={() => remove(m)} accessibilityRole="button" accessibilityLabel={`Remove saved message from ${m.sender}`} style={{ width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' }}>
                      <Bookmark size={18} color={c.primaryStrong} fill={c.primaryStrong} />
                    </Pressable>
                  </View>
                  <Text style={{ color: c.textPrimary, fontSize: 15, lineHeight: 21, marginTop: -6, paddingBottom: 6 }}>{m.text || m.kind}</Text>
                </Pressable>
              ))}
            </Group>
          </>
        )}
        {reminders.length ? (
          <>
            <SectionLabel>Reminders</SectionLabel>
            <Group>
              {reminders.map((r, i) => (
                <Row
                  key={r.id}
                  first={i === 0}
                  title={r.preview}
                  subtitle={`${r.chatName} · ${formatWhen(r.remindAt)}`}
                  chevron={false}
                  right={
                    <View style={{ flexDirection: 'row' }}>
                      <Pressable onPress={() => { snoozeReminder(r.id); refresh(); }} accessibilityRole="button" accessibilityLabel="Snooze one hour" style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: c.primaryStrong, fontWeight: '600' }}>Snooze</Text>
                      </Pressable>
                      <Pressable onPress={() => { completeReminder(r.id); refresh(); }} accessibilityRole="button" accessibilityLabel="Mark reminder done" style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: c.primaryStrong, fontWeight: '600' }}>Done</Text>
                      </Pressable>
                    </View>
                  }
                />
              ))}
            </Group>
          </>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 6, marginHorizontal: 30, marginTop: 14, marginBottom: 30 }}>
          <Lock size={13} color={c.textSecondary} style={{ marginTop: 3 }} />
          <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>
            Only you can see this. The sender is not told. If the sender deletes a message for everyone, your saved copy goes too.
          </Text>
        </View>
      </ScrollView>
      {undo ? (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 30, borderRadius: 16, backgroundColor: c.textPrimary, flexDirection: 'row', alignItems: 'center', paddingLeft: 16 }}>
          <Text style={{ flex: 1, color: c.white }}>Removed from Saved</Text>
          <Pressable onPress={() => { restoreSaved(undo); setUndo(null); refresh(); }} accessibilityRole="button" style={{ minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' }}>
            <Text style={{ color: c.primaryStrong, fontWeight: '800' }}>Undo</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

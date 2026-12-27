import PlaceText from '../components/location/PlaceText';
import { visibleText } from '../services/visibleText';
import React, { useCallback, useState } from 'react';
import { openChatAtMessage } from '../services/search/openChatAtMessage';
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
  const [syncFailed, setSyncFailed] = useState(false);
  const refresh = () => { setItems(listSaved()); setReminders(listReminders().filter(r => !r.doneAt)); };
  const sync = useCallback(() => {
    let live = true;
    Promise.all([syncSaved(), syncReminders()])
      .then(ok => { if (live) { setSyncFailed(ok.some(x => !x)); refresh(); } })
      .catch(() => { if (live) setSyncFailed(true); });
    return () => { live = false; };
  }, []);
  useFocusEffect(useCallback(() => { refresh(); return sync(); }, [sync]));
  const shown = items.filter(i => filter === 'all' || i.kind === filter);

  const open = (m: SavedMessage) => openChatAtMessage(navigation, m.chatId, m.messageId);
  const remove = (m: SavedMessage) => { unsaveMessage(m.chatId, m.messageId); setUndo(m); refresh(); };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Saved Messages" onBack={() => navigation.goBack()} />
      <ScrollView>
        {syncFailed ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginTop: 8, paddingLeft: 14, borderRadius: 12, backgroundColor: c.surface2 }}>
            <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13 }}>Couldn't sync. Showing what is on this phone.</Text>
            <Pressable onPress={() => { sync(); }} accessibilityRole="button" accessibilityLabel="Try syncing again" style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' }}>
              <Text style={{ color: c.primaryStrong, fontWeight: '600' }}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        <ChipRow items={FILTERS} active={filter} onChange={setFilter} />
        {shown.length === 0 ? (
          <EmptyState icon={<Bookmark size={40} color={c.textSecondary} />} title="Nothing saved" body="Long-press a message and choose Save." />
        ) : (
          <>
            <SectionLabel>{`Saved by you · ${shown.length} ${shown.length === 1 ? 'item' : 'items'}`}</SectionLabel>
            <Group>
              {shown.map((m, i) => (
                <Pressable key={m.id} onPress={() => open(m)} accessibilityRole="button" accessibilityLabel={`${visibleText(m.text) || m.kind}, from ${m.sender} in ${m.chatName}`} style={{ minHeight: 68, paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: i ? 0.5 : 0, borderColor: c.hairline }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ color: c.textSecondary, fontSize: 12.5, flex: 1 }} numberOfLines={1}>{`From ${m.sender} · ${m.chatName}`}</Text>
                    <Pressable onPress={() => remove(m)} accessibilityRole="button" accessibilityLabel={`Remove saved message from ${m.sender}`} style={{ width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' }}>
                      <Bookmark size={18} color={c.primaryStrong} fill={c.primaryStrong} />
                    </Pressable>
                  </View>
                  <View style={{ marginTop: -6, paddingBottom: 6 }}><PlaceText source={m.text} style={{ color: c.textPrimary, fontSize: 15, lineHeight: 21 }}>{visibleText(m.text) || m.kind}</PlaceText></View>
                </Pressable>
              ))}
            </Group>
          </>
        )}
        <SectionLabel>Reminders</SectionLabel>
        {reminders.length === 0 ? (
          <Text style={{ marginHorizontal: 30, color: c.textSecondary, fontSize: 14 }}>No reminders</Text>
        ) : (
          <>
            <Group>
              {reminders.map((r, i) => (
                <Row
                  key={r.id}
                  first={i === 0}
                  title={r.preview}
                  subtitle={`${r.chatName} · ${formatWhen(r.remindAt)}`}
                  chevron={false}
                  right={
                    <View style={{ flexDirection: 'row', gap: 4 }}>
                      <Pressable onPress={() => { snoozeReminder(r.id); refresh(); }} accessibilityRole="button" accessibilityLabel="Snooze one hour" style={{ minHeight: 44, minWidth: 56, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: c.primaryStrong, fontWeight: '600' }}>Snooze</Text>
                      </Pressable>
                      <Pressable onPress={() => { completeReminder(r.id); refresh(); }} accessibilityRole="button" accessibilityLabel="Mark reminder done" style={{ minHeight: 44, minWidth: 56, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: c.primaryStrong, fontWeight: '600' }}>Done</Text>
                      </Pressable>
                    </View>
                  }
                />
              ))}
            </Group>
          </>
        )}
        <View style={{ flexDirection: 'row', gap: 6, marginHorizontal: 30, marginTop: 14, marginBottom: 30 }}>
          <Lock size={13} color={c.textSecondary} style={{ marginTop: 3 }} />
          <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>
            Saved messages stay on this phone and only you can see them. The sender is not told. If the sender deletes a message for everyone, your saved copy goes too.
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

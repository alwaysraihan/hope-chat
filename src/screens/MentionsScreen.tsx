import React, { useCallback, useEffect, useState } from 'react';
import { openChatAtMessage } from '../services/search/openChatAtMessage';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { AtSign } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { EmptyState, ErrorState, Group, NavHeader, Row } from '../ui';
import { MentionItem, formatWhen, fetchMentions } from '../services/v2/interactive';

/** Messages that mention you, oldest unread first. Route params: { chatId?: string }. Tap jumps to the message in its chat. */
export default function MentionsScreen({ navigation, route }: { navigation: any; route?: { params?: { chatId?: string } } }) {
  const c = useColors();
  const [items, setItems] = useState<MentionItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    void fetchMentions(route?.params?.chatId).then(r => (r.ok ? setItems(r.items) : setFailed(true)));
  }, [route?.params?.chatId]);
  useEffect(() => { load(); }, [load]);
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Mentions" onBack={() => navigation.goBack()} />
      <ScrollView>
        {failed && !items ? (
          <ErrorState onRetry={load} />
        ) : !items ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={c.primary} />
        ) : items.length === 0 ? (
          <EmptyState icon={<AtSign size={40} color={c.textSecondary} />} title="No mentions" body="When someone @mentions you, it shows up here, even if you muted the group." />
        ) : (
          <Group style={{ marginTop: 12 }}>
            {items.map((m, i) => (
              <Row key={m.id} first={i === 0} title={m.text} subtitle={`${m.sender} in ${m.chatName} · ${formatWhen(m.at)}`} onPress={() => openChatAtMessage(navigation, m.chatId, m.id)} />
            ))}
          </Group>
        )}
        <Text style={{ marginHorizontal: 30, marginTop: 14, color: c.textSecondary, fontSize: 13 }}>Mentions are read from your own messages on this phone.</Text>
      </ScrollView>
    </View>
  );
}

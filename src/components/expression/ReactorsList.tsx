import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useColors } from '../../hooks/useColors';
import { Avatar, Group } from '../../ui';
import { useAppSelector } from '../../hooks/redux';
import { selectAuthToken } from '../../redux/features/auth/authSlice';
import { fetchMessageReactions, reactToMessage, type RemoteReaction } from '../../services/chatService';
import { Toast } from '../Toast';

type Props = { chatId: string; messageId: string; myUserId?: string; v2?: boolean; onProfile?: (userId: string) => void };

/** Who reacted with what. Tabs filter by emoji; your own row removes your reaction. */
export default function ReactorsList({ chatId, messageId, myUserId, v2 = true, onProfile }: Props) {
  const c = useColors();
  const token = useAppSelector(selectAuthToken);
  const [rows, setRows] = useState<RemoteReaction[] | null>(null);
  const [tab, setTab] = useState('All');

  const load = useCallback(async () => {
    if (!token) { setRows([]); return; }
    setRows(await fetchMessageReactions(chatId, messageId, token));
  }, [chatId, messageId, token]);
  useEffect(() => { void load(); }, [load]);

  const emojis = useMemo(() => {
    const m = new Map<string, number>();
    (rows ?? []).forEach(r => m.set(r.emoji, (m.get(r.emoji) ?? 0) + 1));
    return [...m.entries()];
  }, [rows]);
  const shown = (rows ?? []).filter(r => tab === 'All' || r.emoji === tab);
  const activeTab = tab === 'All' || emojis.some(([e]) => e === tab) ? tab : 'All';

  const remove = async (r: RemoteReaction) => {
    if (!token) return;
    const ok = await reactToMessage(messageId, r.emoji, token, v2);
    if (ok) { setRows(prev => (prev ?? []).filter(x => x !== r)); Toast.success('Reaction removed'); }
    else Toast.error('Could not remove your reaction. Try again.');
  };

  if (rows === null) return <View style={{ padding: 40 }}><ActivityIndicator color={c.primaryStrong} accessibilityLabel="Loading reactions" /></View>;
  if (rows.length === 0) {
    return (
      <View style={{ padding: 32, alignItems: 'center', gap: 6 }} accessibilityRole="alert">
        <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '700' }}>No reactions to show</Text>
        <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>Reactions on this message will appear here.</Text>
      </View>
    );
  }
  const tabs: Array<[string, string]> = [['All', `All ${rows.length}`], ...emojis.map(([e, n]) => [e, `${e} ${n}`] as [string, string])];
  return (
    <View>
      <Text style={{ color: c.textPrimary, fontSize: 18, fontWeight: '800', paddingHorizontal: 18, paddingBottom: 8 }} accessibilityRole="header">{`${rows.length} ${rows.length === 1 ? 'reaction' : 'reactions'}`}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 8, paddingBottom: 10 }} accessibilityRole="tablist">
        {tabs.map(([k, label]) => (
          <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: activeTab === k }} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: activeTab === k ? c.primaryStrong : c.surface2 }}>
            <Text style={{ color: activeTab === k ? '#FFFFFF' : c.textPrimary, fontSize: 15, fontWeight: '600' }}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Group>
        {shown.map((r, i) => {
          const me = !!myUserId && r.userId === myUserId;
          return (
            <Pressable
              key={`${r.userId}-${r.emoji}-${i}`}
              onPress={() => (me ? void remove(r) : onProfile?.(r.userId))}
              accessibilityRole="button"
              accessibilityLabel={`${r.userName}${me ? ' (you)' : ''} reacted ${r.emoji}. ${me ? 'Tap to remove' : 'Tap to see profile'}`}
              style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hairline }}
            >
              <Avatar uri={r.avatar} name={r.userName} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '600' }}>{me ? `${r.userName} (you)` : r.userName}</Text>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>{me ? 'Tap to remove' : onProfile ? 'Tap to see profile' : ''}</Text>
              </View>
              <Text style={{ fontSize: 26 }}>{r.emoji}</Text>
            </Pressable>
          );
        })}
      </Group>
    </View>
  );
}

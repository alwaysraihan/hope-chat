import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { ChipRow, EmptyState, NavHeader, SearchField } from '../ui';
import { SearchKind, formatWhen, highlightParts, searchChat } from '../services/v2/interactive';

const FILTERS = [{ key: 'all', label: 'All' }, { key: 'photo', label: 'Photos' }, { key: 'link', label: 'Links' }, { key: 'file', label: 'Files' }, { key: 'voice', label: 'Voice' }];

/**
 * Search in this conversation. Route params: { chatId: string, chatName?: string }.
 * Searches only messages this phone has already opened ("Searching messages on this phone"). Matches are highlighted
 * with a counter and up/down buttons; filters narrow by type. Tapping a hit jumps to it in the thread.
 */
export default function ChatSearchScreen({ navigation, route }: { navigation: any; route: { params: { chatId: string; chatName?: string } } }) {
  const c = useColors();
  const { chatId, chatName } = route.params;
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<SearchKind>('all');
  const [pos, setPos] = useState(0);
  const hits = useMemo(() => searchChat(chatId, q, kind), [chatId, q, kind]);
  const idx = Math.min(pos, Math.max(0, hits.length - 1));
  const jump = (id: string) => navigation.navigate({ name: 'Inbox', params: { jumpToMessageId: id, chatId }, merge: true });
  const step = (d: number) => hits.length && setPos((idx + d + hits.length) % hits.length);
  const arrow = (label: string, onPress: () => void, node: React.ReactNode) => (
    <Pressable onPress={onPress} disabled={!hits.length} accessibilityRole="button" accessibilityLabel={label} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: hits.length ? 1 : 0.3 }}>{node}</Pressable>
  );
  const filtering = q.trim() !== '' || kind !== 'all';
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={chatName ? `Search in ${chatName}` : 'Search'} onBack={() => navigation.goBack()} />
      <SearchField style={{ backgroundColor: c.cardBg }} value={q} onChangeText={t => { setQ(t); setPos(0); }} placeholder="Search this chat" autoFocus accessibilityLabel="Search this chat" />
      <ChipRow items={FILTERS} active={kind} onChange={k => { setKind(k as SearchKind); setPos(0); }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 }}>
        <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13 }}>
          {hits.length ? `${idx + 1} of ${hits.length} results${chatName ? ` in ${chatName}` : ''}` : 'Searching messages on this phone'}
          {kind !== 'all' ? ` · Showing ${FILTERS.find(f => f.key === kind)?.label.toLowerCase()}` : ''}
        </Text>
        {arrow('Previous match', () => step(-1), <ChevronUp size={22} color={c.textPrimary} />)}
        {arrow('Next match', () => step(1), <ChevronDown size={22} color={c.textPrimary} />)}
      </View>
      <FlatList
        data={hits}
        keyExtractor={m => m.id}
        ListEmptyComponent={filtering ? <EmptyState title="No results" body="Try another word. Only messages this phone has opened can be searched." /> : undefined}
        renderItem={({ item, index }) => (
          <Pressable onPress={() => jump(item.id)} accessibilityRole="button" style={{ minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: index === idx && q ? c.surface2 : 'transparent' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: c.textPrimary, fontSize: 13, fontWeight: '700' }}>{item.sender}</Text>
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>{formatWhen(item.at)}</Text>
            </View>
            <Text style={{ color: c.textPrimary, fontSize: 15.5 }} numberOfLines={2}>
              {highlightParts(item.text, q).map((p, i) => (
                <Text key={i} style={p.match ? { fontWeight: '800', textDecorationLine: 'underline' } : undefined}>{p.text}</Text>
              ))}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

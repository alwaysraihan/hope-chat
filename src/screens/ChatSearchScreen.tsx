import { visibleText } from '../services/visibleText';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { useT } from '../hooks/useT';
import { Button, ChipRow, EmptyState, NavHeader, SearchField } from '../ui';
import { SearchKind, formatWhen, highlightParts, searchChat } from '../services/v2/interactive';
import { snippet } from '../services/search/searchCore';
import { expiryChecker } from '../services/search/expired';
import { openChatAtMessage } from '../services/search/openChatAtMessage';
import { useChatHistory, useHistoryContext } from '../services/search/useChatHistory';
import { useLockGate } from '../services/search/useLockGate';

/** Hits are read from the index, so the history walk keeps nothing itself. */
const keepNothing = () => false;

/**
 * Search in this conversation. Route params: { chatId: string, chatName?: string }.
 * Messages are end-to-end encrypted, so matching happens on this phone: opening the screen
 * reads the recent history into the index, and "Search older messages" pages further back.
 * Tapping a hit jumps to it in the thread.
 */
export default function ChatSearchScreen({ navigation, route }: { navigation: any; route: { name?: string; params: { chatId: string; chatName?: string } } }) {
  const c = useColors();
  const t = useT();
  const { chatId, chatName } = route.params;
  const locked = useLockGate(navigation, chatId, chatName ?? '', { route: 'ChatSearch', params: route.params });
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<SearchKind>('all');
  const [pos, setPos] = useState(0);
  const listRef = useRef<FlatList>(null);
  const ctx = useHistoryContext(locked ? undefined : chatId);
  const history = useChatHistory(ctx, keepNothing, { maxPages: 6, wanted: 0 });
  const hits = useMemo(
    () => {
      if (locked) return [];
      const gone = expiryChecker(ctx ? [{ id: chatId, isGroup: ctx.useV2, isV1Chat: !ctx.useV2 }] : []);
      return searchChat(chatId, q, kind).filter(m => !gone(chatId, m.at));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chatId, q, kind, locked, ctx?.useV2, history.scanned, history.status],
  );
  const idx = Math.min(pos, Math.max(0, hits.length - 1));
  const jump = (id: string) => openChatAtMessage(navigation, chatId, id);
  const step = (d: number) => hits.length && setPos((idx + d + hits.length) % hits.length);

  useEffect(() => {
    if (idx < hits.length) listRef.current?.scrollToIndex({ index: idx, viewPosition: 0.5, animated: true });
    // Only when the reader steps, not when older results arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  const filters = [
    { key: 'all', label: t.tab_all },
    { key: 'photo', label: t.filter_photos },
    { key: 'link', label: t.filter_links },
    { key: 'file', label: t.filter_files },
    { key: 'voice', label: t.filter_voice },
  ];
  const arrow = (label: string, onPress: () => void, node: React.ReactNode) => (
    <Pressable onPress={onPress} disabled={!hits.length} accessibilityRole="button" accessibilityLabel={label} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: hits.length ? 1 : 0.3 }}>{node}</Pressable>
  );
  const filtering = q.trim() !== '' || kind !== 'all';
  const loading = history.status === 'loading';

  if (locked) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  const footer = loading ? (
    <View style={{ paddingVertical: 20, alignItems: 'center', gap: 6 }}>
      <ActivityIndicator color={c.primary} />
      <Text style={{ color: c.textSecondary, fontSize: 13 }}>{t.search_reading}</Text>
    </View>
  ) : history.status === 'failed' ? (
    <View style={{ padding: 16, gap: 8 }}>
      <Text style={{ color: c.textSecondary, textAlign: 'center' }}>{t.search_failed}</Text>
      <Button title={t.try_again} variant="secondary" onPress={history.retry} />
    </View>
  ) : history.hasMore ? (
    <View style={{ padding: 16 }}>
      <Button title={t.search_older} variant="secondary" onPress={history.loadMore} />
    </View>
  ) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={chatName || t.search_chat} onBack={() => navigation.goBack()} />
      <SearchField style={{ backgroundColor: c.cardBg }} value={q} onChangeText={v => { setQ(v); setPos(0); }} placeholder={t.search_chat} autoFocus accessibilityLabel={t.search_chat} />
      <ChipRow items={filters} active={kind} onChange={k => { setKind(k as SearchKind); setPos(0); }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 }}>
        <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13 }}>
          {hits.length ? `${idx + 1} ${t.search_results_of} ${hits.length}` : t.search_on_phone}
        </Text>
        {arrow('Previous match', () => step(-1), <ChevronUp size={22} color={c.textPrimary} />)}
        {arrow('Next match', () => step(1), <ChevronDown size={22} color={c.textPrimary} />)}
      </View>
      <FlatList
        ref={listRef}
        data={hits}
        keyExtractor={m => m.id}
        keyboardShouldPersistTaps="handled"
        onScrollToIndexFailed={info => listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index })}
        ListEmptyComponent={filtering && !loading ? <EmptyState title={t.search_no_match} body={t.search_try_other} /> : undefined}
        ListFooterComponent={footer}
        renderItem={({ item, index }) => {
          const text = item.text
            ? snippet(visibleText(item.text), q)
            : item.media === 'video' ? t.kind_video : item.kind === 'voice' ? t.kind_voice : t.kind_photo;
          return (
            <Pressable onPress={() => jump(item.id)} accessibilityRole="button" style={{ minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: index === idx && filtering ? c.surface2 : 'transparent' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: c.textPrimary, fontSize: 13, fontWeight: '700' }}>{item.sender}</Text>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>{formatWhen(item.at)}</Text>
              </View>
              <Text style={{ color: c.textPrimary, fontSize: 15.5 }} numberOfLines={2}>
                {highlightParts(text, q).map((p, i) => (
                  <Text key={i} style={p.match ? { fontWeight: '800', color: c.primary } : undefined}>{p.text}</Text>
                ))}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

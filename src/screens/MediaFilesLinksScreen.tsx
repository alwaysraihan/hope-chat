import React, { useState } from 'react';
import { ActivityIndicator, Dimensions, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Image as ImageIcon, Play } from 'lucide-react-native';
import { ChatPhoto, ChatVideoStill } from '../components/message/ChatMedia';
import MediaViewer from '../components/message/MediaViewer';
import { useColors } from '../hooks/useColors';
import { useT } from '../hooks/useT';
import { useLanguage } from '../context/LanguageContext';
import { Button, EmptyState, ErrorState } from '../ui';
import { chatFromRoutes } from '../services/v2/chatFromRoutes';
import type { HistoryItem } from '../services/search/history';
import { useChatHistory, useHistoryContext } from '../services/search/useChatHistory';

const GAP = 2;
const COLS = 3;
const ITEM = (Dimensions.get('window').width - GAP * (COLS - 1)) / COLS;

const isVisual = (i: HistoryItem) => i.media?.type === 'image' || i.media?.type === 'video';

/** Photos and videos of the chat, newest first, grouped by month, read page by page from history. */
const MediaFilesLinksScreen = (_props: { navigation?: any }) => {
  const c = useColors();
  const t = useT();
  const { lang } = useLanguage();
  const navigation = useNavigation();
  // The tabs carry no params; the chat is the info screen underneath them.
  const [chat] = useState(() => chatFromRoutes(navigation.getParent()?.getState()?.routes ?? []));
  const ctx = useHistoryContext(chat?.chatId, chat?.useV2);
  const history = useChatHistory(ctx, isVisual, { maxPages: 5, wanted: 30 });
  const [open, setOpen] = useState<string | null>(null);

  // One section per month, rows of 3 (tight grid, 2px gutters).
  const sections: { title: string; data: HistoryItem[][] }[] = [];
  const byMonth = new Map<string, HistoryItem[]>();
  for (const item of history.items) {
    const month = new Date(item.at).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { month: 'long', year: 'numeric' });
    const list = byMonth.get(month);
    if (list) list.push(item);
    else byMonth.set(month, [item]);
  }
  byMonth.forEach((items, title) => {
    const data: HistoryItem[][] = [];
    for (let i = 0; i < items.length; i += COLS) data.push(items.slice(i, i + COLS));
    sections.push({ title, data });
  });

  if (history.status === 'failed' && !history.items.length) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <ErrorState onRetry={history.retry} />
      </View>
    );
  }

  const footer =
    history.status === 'loading' ? (
      <ActivityIndicator style={{ marginTop: 24 }} color={c.primary} />
    ) : history.status === 'failed' ? (
      <ErrorState onRetry={history.retry} />
    ) : history.hasMore ? (
      <View style={{ padding: 14 }}>
        <Button title={t.look_further} variant="secondary" onPress={history.loadMore} />
      </View>
    ) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <SectionList
        sections={sections}
        keyExtractor={(row, i) => row[0]?.id ?? String(i)}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        windowSize={5}
        renderSectionHeader={({ section }) => (
          <Text style={[styles.month, { color: c.textPrimary }]}>{section.title}</Text>
        )}
        renderItem={({ item: row }) => (
          <View style={{ flexDirection: 'row', gap: GAP, marginBottom: GAP }}>
            {row.map(p => {
              const m = p.media!;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => setOpen(p.id)}
                  accessibilityRole="button"
                  accessibilityLabel={m.type === 'video' ? t.kind_video : t.kind_photo}
                  style={{ width: ITEM, height: ITEM, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}
                >
                  {m.type === 'image' || m.thumbnail ? (
                    <ChatPhoto link={(m.type === 'image' ? m.url : m.thumbnail) ?? ''} style={styles.tile} />
                  ) : (
                    <ChatVideoStill link={m.url ?? ''} style={styles.fill} />
                  )}
                  {m.type === 'video' ? <Play size={26} color="#fff" fill="#fff" /> : null}
                </Pressable>
              );
            })}
          </View>
        )}
        ListEmptyComponent={
          history.status === 'ready' ? (
            <EmptyState icon={<ImageIcon size={32} color={c.textTertiary} />} title={history.hasMore ? t.no_recent_media : t.no_photos} />
          ) : undefined
        }
        ListFooterComponent={footer}
      />
      <MediaViewer
        items={open ? history.items.flatMap(i => (i.media && i.media.type !== 'voice' ? [{ id: i.id, type: i.media.type, url: i.media.url, thumbnail: i.media.thumbnail, at: i.at }] : [])) : []}
        startId={open}
        onClose={() => setOpen(null)}
      />
    </View>
  );
};

export default MediaFilesLinksScreen;

const styles = StyleSheet.create({
  tile: { width: ITEM, height: ITEM },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  month: { fontWeight: '700', fontSize: 15, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
});

import React, { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Link2 } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { useT } from '../hooks/useT';
import { Button, EmptyState, ErrorState, Group, Row } from '../ui';
import { Toast } from '../components/Toast';
import { chatFromRoutes } from '../services/v2/chatFromRoutes';
import type { HistoryItem } from '../services/search/history';
import { extractLinks, linkHost } from '../services/search/searchCore';
import { useChatHistory, useHistoryContext } from '../services/search/useChatHistory';

const hasLink = (i: HistoryItem) => i.kind === 'link';

const shortDate = (at: number) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** Every link shared in the chat, newest first, read page by page from history. */
const LinksScreen = (_props: { navigation?: any }) => {
  const c = useColors();
  const t = useT();
  const navigation = useNavigation();
  const [chat] = useState(() => chatFromRoutes(navigation.getParent()?.getState()?.routes ?? []));
  const ctx = useHistoryContext(chat?.chatId, chat?.useV2);
  const history = useChatHistory(ctx, hasLink, { maxPages: 5, wanted: 20 });
  const links = history.items.flatMap(item => extractLinks(item.text).map(url => ({ key: `${item.id}:${url}`, url, at: item.at })));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {history.status === 'failed' && !links.length ? (
        <ErrorState onRetry={history.retry} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 6, paddingBottom: 40 }}>
          {links.length > 0 ? (
            <Group>
              {links.map((l, i) => (
                <Row
                  key={l.key}
                  first={i === 0}
                  icon={<Link2 size={18} color="#fff" />}
                  iconBg={c.primary}
                  title={linkHost(l.url)}
                  subtitle={l.url}
                  value={shortDate(l.at)}
                  onPress={() => void Linking.openURL(l.url).catch(() => Toast.error("Couldn't open this link."))}
                />
              ))}
            </Group>
          ) : history.status === 'ready' ? (
            <EmptyState icon={<Link2 size={32} color={c.textTertiary} />} title={history.hasMore ? t.no_recent_media : t.no_links} />
          ) : null}
          {history.status === 'loading' ? (
            <ActivityIndicator style={{ marginTop: 24 }} color={c.primary} />
          ) : history.status === 'failed' ? (
            <ErrorState onRetry={history.retry} />
          ) : history.hasMore ? (
            <View style={{ paddingHorizontal: 14, paddingTop: 14 }}>
              <Button title={t.look_further} variant="secondary" onPress={history.loadMore} />
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
};

export default LinksScreen;

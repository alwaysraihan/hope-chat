import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { FileText } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { useT } from '../hooks/useT';
import { Button, EmptyState, ErrorState, Group, Row } from '../ui';
import { Toast } from '../components/Toast';
import FileTypeIcon from '../components/message/v2/FileTypeIcon';
import DocumentViewer from '../components/message/v2/DocumentViewer';
import { chatFromRoutes } from '../services/v2/chatFromRoutes';
import { extensionOfName, fileKind } from '../services/v2/chatFiles';
import { downloadDocument, useDownloadState } from '../services/v2/documents';
import { formatBytes } from '../services/v2/storage';
import type { HistoryItem } from '../services/search/history';
import { useChatHistory, useHistoryContext } from '../services/search/useChatHistory';

const shortDate = (at: number) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const isDocument = (i: HistoryItem) => !!i.file;

/** Every document shared in the chat, newest first, read page by page from history (encrypted ones included). */
const FilesScreen = (_props: { navigation?: any }) => {
  const c = useColors();
  const t = useT();
  const navigation = useNavigation();
  // The tabs carry no params; the chat is the info screen underneath them.
  const [chat] = useState(() => chatFromRoutes(navigation.getParent()?.getState()?.routes ?? []));
  const ctx = useHistoryContext(chat?.chatId, chat?.useV2);
  const history = useChatHistory(ctx, isDocument, { maxPages: 5, wanted: 20 });
  const [viewing, setViewing] = useState<{ path: string; name: string; mime?: string; size?: number } | null>(null);

  const open = async (file: NonNullable<HistoryItem['file']>) => {
    const state = await downloadDocument(file.url, file.name);
    if (state.status === 'done') setViewing({ ...file, path: state.path });
    else if (state.status === 'refused') Toast.error(t.doc_refused);
    else if (state.status === 'failed') Toast.error(t.doc_action_failed);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {history.status === 'failed' && !history.items.length ? (
        <ErrorState onRetry={history.retry} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 6, paddingBottom: 40 }}>
          {history.items.length > 0 ? (
            <Group>
              {history.items.map((item, i) => (
                <DocumentRow key={item.id} item={item} first={i === 0} onPress={() => void open(item.file!)} />
              ))}
            </Group>
          ) : history.status === 'ready' ? (
            <EmptyState
              icon={<FileText size={32} color={c.textTertiary} />}
              title={history.hasMore ? t.doc_none_recent : t.doc_none}
            />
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
      {viewing ? <DocumentViewer {...viewing} onClose={() => setViewing(null)} /> : null}
    </View>
  );
};

function DocumentRow({ item, first, onPress }: { item: HistoryItem; first: boolean; onPress: () => void }) {
  const c = useColors();
  const t = useT();
  const file = item.file!;
  const state = useDownloadState(file.url, file.name);
  const status =
    state.status === 'downloading' ? `${state.percent}%` :
    state.status === 'refused' ? t.doc_refused :
    state.status === 'failed' ? t.doc_failed : '';
  return (
    <Row
      first={first}
      icon={<FileTypeIcon kind={fileKind(file.name, file.mime)} size={18} color="#fff" />}
      iconBg={c.primary}
      title={file.name}
      subtitle={status || [file.size ? formatBytes(file.size) : '', extensionOfName(file.name).toUpperCase()].filter(Boolean).join(' · ')}
      value={shortDate(item.at)}
      onPress={onPress}
    />
  );
}

export default FilesScreen;

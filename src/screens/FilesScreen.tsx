import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { FileText } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { Button, EmptyState, ErrorState, Group, Row } from '../ui';
import { Toast } from '../components/Toast';
import FileTypeIcon from '../components/message/v2/FileTypeIcon';
import { chatFromRoutes } from '../services/v2/chatFromRoutes';
import { fetchChatFiles, fileKind, openChatFile, type ChatFile } from '../services/v2/chatFiles';
import { formatBytes } from '../services/v2/storage';

const shortDate = (iso?: string) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : undefined;
};

const FilesScreen = (_props: { navigation?: any }) => {
  const c = useColors();
  const navigation = useNavigation();
  const token = useAppSelector(selectAuthToken);
  // The tabs carry no params; the chat is the info screen underneath them.
  const [chat] = useState(() => chatFromRoutes(navigation.getParent()?.getState()?.routes ?? []));
  const [files, setFiles] = useState<ChatFile[]>([]);
  const [before, setBefore] = useState<number | string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [openingId, setOpeningId] = useState<string | null>(null);
  const loading = useRef(false);

  const load = useCallback(
    async (cursor: number | string | null) => {
      if (!chat || !token) {
        setStatus('ready');
        return;
      }
      if (loading.current) return;
      loading.current = true;
      setStatus('loading');
      try {
        const page = await fetchChatFiles(chat.chatId, token, chat.useV2, cursor ?? undefined);
        setFiles(prev => (cursor == null ? page.files : [...prev, ...page.files]));
        setBefore(page.nextBefore);
        setStatus('ready');
      } catch {
        setStatus('failed');
      } finally {
        loading.current = false;
      }
    },
    [chat, token],
  );

  useEffect(() => {
    void load(null);
  }, [load]);

  const open = async (file: ChatFile) => {
    if (openingId) return;
    setOpeningId(file.id);
    try {
      await openChatFile(file);
    } catch {
      Toast.error("Couldn't open this file. Try again.");
    } finally {
      setOpeningId(null);
    }
  };

  const footer =
    status === 'loading' ? (
      <ActivityIndicator style={{ marginTop: 24 }} color={c.primary} />
    ) : before != null ? (
      <View style={{ paddingHorizontal: 14, paddingTop: 14 }}>
        <Button title="Look further back" variant="secondary" onPress={() => void load(before)} />
      </View>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {status === 'failed' && files.length === 0 ? (
        <ErrorState onRetry={() => void load(null)} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 6, paddingBottom: 40 }}>
          {files.length > 0 ? (
            <Group>
              {files.map((f, i) => (
                <Row
                  key={f.id}
                  first={i === 0}
                  icon={<FileTypeIcon kind={fileKind(f.name, f.mime)} size={18} color="#fff" />}
                  iconBg={c.primary}
                  title={f.name}
                  subtitle={openingId === f.id ? 'Downloading…' : f.size ? formatBytes(f.size) : undefined}
                  value={shortDate(f.createdAt)}
                  onPress={() => void open(f)}
                />
              ))}
            </Group>
          ) : status === 'ready' ? (
            <EmptyState
              icon={<FileText size={32} color={c.textTertiary} />}
              title={before != null ? 'No files in recent messages' : 'No files yet'}
            />
          ) : null}
          {status === 'failed' ? <ErrorState onRetry={() => void load(before)} /> : footer}
        </ScrollView>
      )}
    </View>
  );
};

export default FilesScreen;

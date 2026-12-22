import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Download, ShieldAlert, X } from 'lucide-react-native';
import { useColors } from '../../../context/ThemeContext';
import { useT } from '../../../hooks/useT';
import { formatBytes } from '../../../services/v2/storage';
import { fileKind } from '../../../services/v2/chatFiles';
import { extensionOfName } from '../../../services/v2/documentWire';
import { cancelDownload, downloadDocument, filePathOf, useDownloadState } from '../../../services/v2/documents';
import FileTypeIcon from './FileTypeIcon';
import UploadRing from './UploadRing';
import { Toast } from '../../Toast';
import DocumentViewer from './DocumentViewer';
import { useOpenMessageMenu } from '../Reaction';

type Props = {
  meta: Record<string, unknown> | undefined;
  isOwn: boolean;
  autoDownload: boolean;
  messageId: string;
};

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export default function DocumentBubble({ meta, isOwn, autoDownload, messageId }: Props) {
  const openMenu = useOpenMessageMenu();
  const c = useColors();
  const t = useT();
  const name = text(meta?.name) || text(meta?.fileName) || text(meta?.filename) || 'File';
  const url = text(meta?.url) || text(meta?.remoteUri);
  const size = typeof meta?.size === 'number' ? meta.size : undefined;
  const mime = text(meta?.mime) || text(meta?.mimeType) || undefined;
  // A local path is only ever my own upload, never something another person sent.
  const localUri = isOwn ? text(meta?.localUri) : '';
  const uploading = meta?.uploading === true;
  const state = useDownloadState(localUri ? '' : url, name);
  const [viewing, setViewing] = useState<string | null>(null);
  const tried = useRef(false);

  useEffect(() => {
    if (isOwn || !autoDownload || localUri || !url || tried.current || state.status !== 'idle') return;
    tried.current = true;
    void downloadDocument(url, name);
  }, [isOwn, autoDownload, localUri, url, name, state.status]);

  const press = async () => {
    if (localUri) {
      setViewing(filePathOf(localUri));
    } else if (state.status === 'done') {
      setViewing(state.path);
    } else if (state.status === 'downloading') {
      cancelDownload(url);
    } else if (url) {
      const result = await downloadDocument(url, name);
      if (result.status === 'done') setViewing(result.path);
      else if (result.status === 'refused') Toast.error(t.doc_refused);
    }
  };

  const fg = isOwn ? '#fff' : c.textPrimary;
  const sub = isOwn ? 'rgba(255,255,255,0.8)' : c.textSecondary;
  const detail = [size ? formatBytes(size) : '', extensionOfName(name).toUpperCase()].filter(Boolean).join(' · ');
  const local = !!localUri;
  const note =
    local ? '' :
    state.status === 'refused' ? t.doc_refused :
    state.status === 'failed' ? t.doc_failed :
    state.status === 'downloading' ? `${state.percent}%` : '';

  return (
    <>
      <Pressable
        onPress={() => void press()}
        // This card takes the touch, so it also opens the message menu (reply, forward, unsend).
        onLongPress={openMenu ?? undefined}
        delayLongPress={350}
        disabled={uploading || (!local && !url)}
        accessibilityRole="button"
        accessibilityLabel={[name, detail, note || (!local && state.status === 'idle' ? t.doc_download : '')].filter(Boolean).join(', ')}
        style={[s.card, { backgroundColor: isOwn ? c.bubbleOut : c.surface }]}
      >
        {uploading ? (
          <UploadRing messageId={messageId} />
        ) : (
          <View style={s.icon}>
            {!local && state.status === 'refused' ? (
              <ShieldAlert size={22} color={isOwn ? '#fff' : c.error} accessible={false} />
            ) : (
              <FileTypeIcon kind={fileKind(name, mime)} size={22} color={fg} />
            )}
          </View>
        )}
        <View style={s.body}>
          <Text numberOfLines={2} ellipsizeMode="middle" style={[s.name, { color: fg }]}>{name}</Text>
          {detail ? <Text style={[s.detail, { color: sub }]}>{detail}</Text> : null}
          {note ? <Text style={[s.detail, { color: state.status === 'refused' && !isOwn ? c.error : sub }]}>{note}</Text> : null}
        </View>
        {local || !url || state.status === 'done' || state.status === 'refused' ? null : (
          <View style={[s.action, { borderColor: sub }]}>
            {state.status === 'downloading' ? (
              <X size={16} color={fg} accessible={false} />
            ) : (
              <Download size={16} color={fg} accessible={false} />
            )}
          </View>
        )}
      </Pressable>
      {viewing ? <DocumentViewer path={viewing} name={name} mime={mime} size={size} onClose={() => setViewing(null)} /> : null}
    </>
  );
}

const s = StyleSheet.create({
  card: { width: 260, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16 },
  icon: { width: 40, height: 40, borderRadius: 10, backgroundColor: 'rgba(127,127,127,0.18)', alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 1 },
  name: { fontWeight: '600', fontSize: 14.5 },
  detail: { fontSize: 12.5 },
  action: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, NativeModules, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExternalLink, FolderDown, Share2, X } from 'lucide-react-native';
import { useColors } from '../../../context/ThemeContext';
import { useT } from '../../../hooks/useT';
import { Toast } from '../../Toast';
import { formatBytes } from '../../../services/v2/storage';
import { fileKind } from '../../../services/v2/chatFiles';
import { extensionOfName } from '../../../services/v2/documentWire';
import { fileUriOf, saveDocument, shareDocument } from '../../../services/v2/documents';
import FileTypeIcon from './FileTypeIcon';

type Props = { path: string; name: string; mime?: string; size?: number; onClose: () => void };

const TEXT_BYTES = 200 * 1024;

/**
 * In-app preview. Text and CSV are shown as plain text; iPhone renders PDF and
 * Office files in a locked-down web view; anything else goes to another app.
 */
export default function DocumentViewer({ path, name, mime, size, onClose }: Props) {
  const c = useColors();
  const t = useT();
  const ext = extensionOfName(name);
  const isText = ext === 'txt' || ext === 'csv';
  const inWeb = Platform.OS === 'ios' && (ext === 'pdf' || ext === 'docx' || ext === 'xlsx' || ext === 'pptx');
  const [body, setBody] = useState<string | null>(null);
  const [webFailed, setWebFailed] = useState(false);
  const [webLoaded, setWebLoaded] = useState(false);
  const uri = fileUriOf(path);

  useEffect(() => {
    if (!isText) return;
    (NativeModules.HopeChatSecure.readPart(path, 0, TEXT_BYTES) as Promise<string>)
      .then(data => setBody(new TextDecoder().decode(Uint8Array.from(atob(data), ch => ch.charCodeAt(0)))))
      .catch(() => setBody(null));
  }, [isText, path]);

  const run = async (action: () => Promise<unknown>) => {
    try {
      if ((await action()) === true) Toast.success(t.doc_saved);
    } catch {
      Toast.error(t.doc_action_failed);
    }
  };
  const share = () => void run(() => shareDocument(path, name, mime));

  return (
    // A page sheet can also be swiped down on iPhone; onRequestClose covers that and Android's back button.
    <Modal visible animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={onClose}>
      {/* Native insets, measured inside the modal, so the close button is never under the status bar. */}
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
        <View style={s.header}>
          <Pressable style={s.iconBtn} onPress={onClose} accessibilityRole="button" accessibilityLabel={t.doc_close}>
            <X size={24} color={c.textPrimary} />
          </Pressable>
          <Text numberOfLines={1} ellipsizeMode="middle" style={[s.title, { color: c.textPrimary }]}>{name}</Text>
          <View style={s.iconBtn} />
        </View>
        <Text style={[s.trust, { color: c.textSecondary }]}>{t.doc_trust}</Text>

        <View style={{ flex: 1 }}>
          {isText && body !== null ? (
            <ScrollView contentContainerStyle={{ padding: 16 }}>
              <Text selectable style={{ color: c.textPrimary, fontSize: 14 }}>{body}</Text>
              {size && size > TEXT_BYTES ? <Text style={[s.trust, { color: c.textSecondary }]}>{t.doc_truncated}</Text> : null}
            </ScrollView>
          ) : inWeb && !webFailed ? (
            <>
              <WebView
                source={{ uri }}
                // Everything passes the whitelist so nothing is handed to Linking; the check below refuses it.
                originWhitelist={['*']}
                onShouldStartLoadWithRequest={r => r.url.startsWith('file://') && r.url.split('#')[0]!.endsWith(uri.slice(uri.lastIndexOf('/')))}
                allowingReadAccessToURL={uri}
                javaScriptEnabled={false}
                onLoadEnd={() => setWebLoaded(true)}
                onError={() => setWebFailed(true)}
                style={{ flex: 1 }}
              />
              {webLoaded ? null : (
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.loading, { backgroundColor: c.background }]}>
                  <ActivityIndicator size="large" color={c.primary} />
                </View>
              )}
            </>
          ) : (
            <View style={s.placeholder}>
              <View style={[s.bigIcon, { backgroundColor: c.surface2 }]}>
                <FileTypeIcon kind={fileKind(name, mime)} size={44} color={c.primary} />
              </View>
              <Text style={[s.name, { color: c.textPrimary }]}>{name}</Text>
              <Text style={{ color: c.textSecondary }}>{[size ? formatBytes(size) : '', ext.toUpperCase()].filter(Boolean).join(' · ')}</Text>
              <Pressable style={[s.open, { backgroundColor: c.primary }]} onPress={share} accessibilityRole="button">
                <ExternalLink size={18} color="#fff" accessible={false} />
                <Text style={s.openText}>{t.doc_open_with}</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View style={[s.bar, { borderTopColor: c.border }]}>
          <Pressable style={s.barBtn} onPress={() => void run(() => saveDocument(path, name, mime))} accessibilityRole="button">
            <FolderDown size={22} color={c.primary} accessible={false} />
            <Text style={[s.barText, { color: c.textPrimary }]}>{t.doc_save}</Text>
          </Pressable>
          <Pressable style={s.barBtn} onPress={share} accessibilityRole="button">
            <Share2 size={22} color={c.primary} accessible={false} />
            <Text style={[s.barText, { color: c.textPrimary }]}>{t.doc_share}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600' },
  trust: { textAlign: 'center', fontSize: 12, paddingHorizontal: 16, paddingBottom: 8 },
  loading: { alignItems: 'center', justifyContent: 'center' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  bigIcon: { width: 96, height: 96, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  open: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22, height: 46, borderRadius: 23, marginTop: 14 },
  openText: { color: '#fff', fontWeight: '700', fontSize: 15.5 },
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  barBtn: { flex: 1, alignItems: 'center', gap: 4 },
  barText: { fontSize: 12.5, fontWeight: '500' },
});

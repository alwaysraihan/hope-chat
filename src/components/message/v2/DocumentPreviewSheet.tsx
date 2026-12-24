import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Send, X } from 'lucide-react-native';
import { ScreenBars } from '../../../ui/ScreenBars';
import { useT } from '../../../hooks/useT';
import { formatBytes } from '../../../services/v2/storage';
import { fileKind } from '../../../services/v2/chatFiles';
import { extensionOfName } from '../../../services/v2/documentWire';
import type { PickedDocument } from '../../../services/v2/documents';
import FileTypeIcon from './FileTypeIcon';

type Props = {
  /** null hides the sheet. */
  document: PickedDocument | null;
  onCancel: () => void;
  onSend: (document: PickedDocument, caption: string) => void;
};

/** Review a picked document, add a caption, then send. Same frame as MediaPreviewSheet. */
export default function DocumentPreviewSheet({ document, onCancel, onSend }: Props) {
  const t = useT();
  const [caption, setCaption] = useState('');
  const sent = useRef(false);

  useEffect(() => {
    sent.current = false;
    setCaption('');
  }, [document]);

  if (!document) return null;
  const send = () => {
    // A double tap must not send it twice.
    if (sent.current) return;
    sent.current = true;
    onSend(document, caption.trim());
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onCancel}>
      <ScreenBars icons="light" />
      {/* "padding" overwrites this view's own paddingBottom, so the safe area goes on the child. With the
          keyboard up the child ends above the home indicator and its bottom inset becomes zero by itself. */}
      <KeyboardAvoidingView behavior="padding" style={s.root}>
        <SafeAreaView style={s.safe}>
          <View style={s.header}>
            <Pressable style={s.iconBtn} onPress={onCancel} accessibilityRole="button" accessibilityLabel={t.doc_cancel}>
              <X size={24} color="#fff" />
            </Pressable>
          </View>
          <View style={s.center}>
            <View style={s.icon}>
              <FileTypeIcon kind={fileKind(document.name, document.mime)} size={56} color="#FF4E8C" />
            </View>
            <Text style={s.name} numberOfLines={3}>{document.name}</Text>
            <Text style={s.detail}>{`${formatBytes(document.size)} · ${extensionOfName(document.name).toUpperCase()}`}</Text>
          </View>
          <View style={s.composer}>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder={t.doc_caption}
              placeholderTextColor="#9A9AA5"
              style={s.input}
              multiline
              maxLength={1000}
              accessibilityLabel={t.doc_caption}
            />
            <Pressable style={s.send} onPress={send} accessibilityRole="button" accessibilityLabel={t.doc_send}>
              <Send size={20} color="#fff" />
            </Pressable>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  safe: { flex: 1 },
  header: { flexDirection: 'row', paddingHorizontal: 8 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 10 },
  icon: { width: 120, height: 120, borderRadius: 28, backgroundColor: '#1C1C23', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  name: { color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  detail: { color: '#9A9AA5', fontSize: 14 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  input: { flex: 1, minHeight: 44, maxHeight: 110, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: '#1C1C23', color: '#fff', fontSize: 15.5 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FF4E8C', alignItems: 'center', justifyContent: 'center' },
});

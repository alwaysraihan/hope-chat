import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Chip, EmptyState, type } from '../../ui';
import { Dialog } from '../AppDialog';
import { Toast } from '../Toast';
import { deleteReply, fillReply, saveReply, type SavedReply } from '../../services/v2/shopChat';
import { ShopSheet } from './shared';

/** shsreplies / shsreplyedit / shsslash. Picking one fills the composer; nothing sends until the seller taps send. */
export default function SavedRepliesSheet({ visible, replies, customerName, shopName, onPick, onClose }: {
  visible: boolean; replies: SavedReply[]; customerName: string; shopName: string; onPick: (text: string, productId?: string) => void; onClose: () => void;
}) {
  const c = useColors();
  const [edit, setEdit] = useState<{ id?: string; shortcut: string; text: string } | null>(null);
  const field = { minHeight: 44, borderRadius: 12, backgroundColor: c.surface2, paddingHorizontal: 12, color: c.textPrimary } as const;
  const del = (r: SavedReply) => Dialog.alert('Delete this reply?', r.shortcut, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { const undo = deleteReply(r.id); Toast.show('Reply deleted', 'info'); void undo; } },
  ]);
  if (edit) {
    const ok = edit.shortcut.replace(/[^a-zA-Z0-9]/g, '').length > 0 && edit.text.trim().length > 0;
    return (
      <ShopSheet visible={visible} title={edit.id ? 'Edit saved reply' : 'New saved reply'} onClose={() => setEdit(null)}
        footer={<><Button title="Save" disabled={!ok} onPress={() => { saveReply({ id: edit.id, shortcut: edit.shortcut, text: edit.text.trim() }); setEdit(null); }} /><Button variant="plain" title="Cancel" onPress={() => setEdit(null)} /></>}>
        <Text style={[type.sectionLabel, { color: c.textSecondary }]}>Shortcut</Text>
        <TextInput value={edit.shortcut} onChangeText={v => setEdit({ ...edit, shortcut: v })} autoCapitalize="none" placeholder="/size" placeholderTextColor={c.placeholder} accessibilityLabel="Shortcut" style={[field, { marginTop: 6 }]} />
        <Text style={[type.caption, { color: c.textSecondary, marginTop: 4 }]}>Letters and numbers only. Use it by typing / in a chat.</Text>
        <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 14 }]}>Message</Text>
        <TextInput value={edit.text} onChangeText={v => setEdit({ ...edit, text: v })} multiline accessibilityLabel="Message" style={[field, { marginTop: 6, minHeight: 90, paddingTop: 10, textAlignVertical: 'top' }]} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <Chip label="Insert name" onPress={() => setEdit({ ...edit, text: `${edit.text}{name}` })} />
          <Chip label="Insert shop" onPress={() => setEdit({ ...edit, text: `${edit.text}{shop}` })} />
        </View>
        <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 14 }]}>Customer sees</Text>
        <View style={{ backgroundColor: c.bubbleIn, padding: 12, borderRadius: 16, marginTop: 6 }}><Text style={{ color: c.bubbleTextIn }}>{fillReply(edit.text, { name: customerName, shop: shopName }) || ' '}</Text></View>
      </ShopSheet>
    );
  }
  return (
    <ShopSheet visible={visible} title="Saved replies" onClose={onClose} footer={<Button title="New reply" onPress={() => setEdit({ shortcut: '/', text: '' })} />}>
      {replies.length === 0 ? <EmptyState title="No saved replies yet" body="Save answers you send often, then type / in a shop chat to use them." /> : replies.map(r => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56 }}>
          <Pressable onPress={() => { onPick(fillReply(r.text, { name: customerName, shop: shopName }), r.productId); onClose(); }} accessibilityRole="button" accessibilityLabel={`Use reply ${r.shortcut}`} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
            <Text style={[type.rowTitle, { color: c.textPrimary }]}>{r.shortcut}</Text>
            <Text style={[type.caption, { color: c.textSecondary }]} numberOfLines={1}>{r.text}</Text>
          </Pressable>
          <Chip label="Edit" onPress={() => setEdit({ id: r.id, shortcut: r.shortcut, text: r.text })} />
          <View style={{ width: 8 }} />
          <Chip label="Delete" onPress={() => del(r)} />
        </View>
      ))}
    </ShopSheet>
  );
}

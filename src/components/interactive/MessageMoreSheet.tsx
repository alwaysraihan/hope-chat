import React from 'react';
import { Text, View } from 'react-native';
import { Bell, Bookmark, BookmarkMinus, Clock, Languages } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Group, Row } from '../../ui';
import SheetFrame from './SheetFrame';

/** Extends the long-press menu: keep it (Save, Remind), understand it (Translate). Each row says what happens. */
export default function MessageMoreSheet({
  visible,
  preview,
  saved,
  onClose,
  onSave,
  onRemind,
  onTranslate,
  onSendLater,
}: {
  visible: boolean;
  preview: string;
  saved: boolean;
  onClose: () => void;
  onSave: () => void;
  onRemind: () => void;
  onTranslate: () => void;
  /** Only for your own draft text: omit to hide. */
  onSendLater?: () => void;
}) {
  const c = useColors();
  const icon = (I: typeof Bell) => <I size={18} color="#fff" />;
  return (
    <SheetFrame visible={visible} title="Message" onClose={onClose}>
      <View style={{ marginHorizontal: 14, marginBottom: 10, borderRadius: 16, backgroundColor: c.surface2, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Text numberOfLines={2} style={{ color: c.textSecondary, fontSize: 14 }}>{preview}</Text>
      </View>
      <Group>
        <Row first icon={icon(saved ? BookmarkMinus : Bookmark)} iconBg="#FF9F0A" title={saved ? 'Remove from Saved' : 'Save'} subtitle="Private copy in Saved messages" chevron={false} onPress={onSave} />
        <Row icon={icon(Bell)} iconBg={c.primaryStrong} title="Remind Me" subtitle="Get a nudge at a time you pick" onPress={onRemind} />
        <Row icon={icon(Languages)} iconBg="#0A84FF" title="Translate" subtitle="Shown under the message" onPress={onTranslate} />
        {onSendLater ? <Row icon={icon(Clock)} iconBg="#8E8E99" title="Send Later" subtitle="Schedule a reply" onPress={onSendLater} /> : null}
      </Group>
    </SheetFrame>
  );
}

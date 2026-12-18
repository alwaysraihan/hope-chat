import React, { useState } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { Pencil } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { getQuickReplies } from '../../services/v2/interactive';

/** One row of tall chips above the composer. Tapping fills the field, it does not send. `onEdit` opens QuickReplies. */
export default function QuickRepliesBar({ onPick, onEdit }: { onPick: (text: string) => void; onEdit?: () => void }) {
  const c = useColors();
  const [list] = useState(getQuickReplies);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingVertical: 8 }} keyboardShouldPersistTaps="handled">
      {list.map(r => (
        <Pressable key={r} onPress={() => onPick(r)} accessibilityRole="button" accessibilityLabel={`Use reply: ${r}`} style={{ minHeight: 44, maxWidth: 240, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: c.surface2 }}>
          <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: '500' }}>{r}</Text>
        </Pressable>
      ))}
      {onEdit ? (
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit quick replies" style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 }}>
          <Pencil size={18} color={c.textPrimary} />
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

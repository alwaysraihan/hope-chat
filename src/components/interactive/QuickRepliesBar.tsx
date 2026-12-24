import React, { useState } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { Pencil } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useT } from '../../hooks/useT';
import { getQuickReplies } from '../../services/v2/interactive';
import { suggestReplies } from '../../services/v2/quickSuggest';
import { getAutoSuggest, getQuickUsage, notePick } from '../../services/v2/quickSuggestStore';

/**
 * One row of tall chips above the composer: the user's own replies first, then
 * suggestions for this time of day (outlined). Tapping fills the field, it does
 * not send. `onEdit` opens QuickReplies.
 */
export default function QuickRepliesBar({ onPick, onEdit }: { onPick: (text: string) => void; onEdit?: () => void }) {
  const c = useColors();
  const t = useT();
  const { lang } = useLanguage();
  const [chips] = useState(() => {
    const own = getQuickReplies();
    const auto = getAutoSuggest() ? suggestReplies({ now: new Date(), lang, own, usage: getQuickUsage() }) : [];
    return [...own.map(text => ({ text, auto: false })), ...auto.map(s => ({ text: s.text, auto: true }))];
  });
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingVertical: 8 }} keyboardShouldPersistTaps="handled">
      {chips.map(({ text, auto }) => (
        <Pressable
          key={text}
          onPress={() => { notePick(text); onPick(text); }}
          accessibilityRole="button"
          accessibilityLabel={`${auto ? t.qr.useSuggested : t.qr.use}: ${text}`}
          style={{ minHeight: 44, maxWidth: 240, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: auto ? 'transparent' : c.surface2, borderWidth: auto ? 1 : 0, borderColor: c.surface2 }}
        >
          <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: '500' }}>{text}</Text>
        </Pressable>
      ))}
      {onEdit ? (
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={t.qr.edit} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 }}>
          <Pencil size={18} color={c.textPrimary} />
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

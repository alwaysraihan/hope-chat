import React, { useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowDown, ArrowUp, X } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Group, NavHeader, Row, SectionLabel } from '../ui';
import { Footnote, RowAction } from '../components/settings/parts';
import { useLanguage } from '../context/LanguageContext';
import { useT } from '../hooks/useT';
import { suggestReplies } from '../services/v2/quickSuggest';
import { getAutoSuggest, getQuickUsage, setAutoSuggest } from '../services/v2/quickSuggestStore';
import { QUICK_REPLY_LIMIT, getQuickReplies, setQuickReplies } from '../services/v2/interactive';

/** Edit quick replies: add, reorder, delete. Limit 10 so the strip stays useful. Stored on this phone. */
export default function QuickRepliesScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const t = useT();
  const { lang } = useLanguage();
  const [auto, setAuto] = useState(getAutoSuggest);
  const [list, setList] = useState(getQuickReplies);
  const [text, setText] = useState('');
  const save = (next: string[]) => { setList(next); setQuickReplies(next); };
  const move = (i: number, d: number) => { const n = [...list]; [n[i], n[i + d]] = [n[i + d], n[i]]; save(n); };
  const full = list.length >= QUICK_REPLY_LIMIT;
  const suggested = auto ? suggestReplies({ now: new Date(), lang, own: list, usage: getQuickUsage() }) : [];
  const icon = (label: string, onPress: () => void, node: React.ReactNode, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }}>{node}</Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={t.qr.title} onBack={() => navigation.goBack()} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled">
        <SectionLabel>{`${t.qr.yours} · ${list.length}/${QUICK_REPLY_LIMIT}`}</SectionLabel>
        <Group>
          {list.map((r, i) => (
            <View key={`${r}${i}`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: 4, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderTopColor: c.hairline }}>
              {icon(`${t.qr.remove}: ${r}`, () => save(list.filter((_, j) => j !== i)), <X size={20} color={c.error} />)}
              <Text style={{ flex: 1, color: c.textPrimary, fontSize: 15.5, paddingVertical: 12 }}>{r}</Text>
              {icon(t.qr.up, () => move(i, -1), <ArrowUp size={18} color={c.textSecondary} />, i === 0)}
              {icon(t.qr.down, () => move(i, 1), <ArrowDown size={18} color={c.textSecondary} />, i === list.length - 1)}
            </View>
          ))}
        </Group>
        {list.length < QUICK_REPLY_LIMIT ? (
          <View style={{ padding: 14, gap: 10 }}>
            <TextInput value={text} onChangeText={setText} placeholder={t.qr.placeholder} placeholderTextColor={c.placeholder} accessibilityLabel={t.qr.newReply} maxLength={120} style={{ backgroundColor: c.cardBg, color: c.textPrimary, borderRadius: 14, paddingHorizontal: 14, minHeight: 48, fontSize: 16 }} />
            <Button title={t.qr.add} variant="secondary" disabled={!text.trim()} onPress={() => { save([...list, text.trim()]); setText(''); }} />
          </View>
        ) : null}
        <Text style={{ marginHorizontal: 30, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>{t.qr.note}</Text>
        <SectionLabel>{t.qr.suggested}</SectionLabel>
        <Group>
          <Row first title={t.qr.autoTitle} toggle={{ value: auto, onChange: v => { setAutoSuggest(v); setAuto(v); } }} />
          {suggested.map(s => (
            <Row
              key={s.id}
              title={s.text}
              right={full ? undefined : <RowAction label={t.qr.add} accessibilityLabel={`${t.qr.add}: ${s.text}`} onPress={() => save([...list, s.text])} />}
            />
          ))}
        </Group>
        <Footnote>{t.qr.explain}</Footnote>
        <View style={{ height: 32 }} />
      </KeyboardAwareScrollView>
    </View>
  );
}

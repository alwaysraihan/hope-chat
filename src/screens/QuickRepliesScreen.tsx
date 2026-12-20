import React, { useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowDown, ArrowUp, X } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Group, NavHeader, SectionLabel } from '../ui';
import { QUICK_REPLY_LIMIT, getQuickReplies, setQuickReplies } from '../services/v2/interactive';

/** Edit quick replies: add, reorder, delete. Limit 10 so the strip stays useful. Stored on this phone. */
export default function QuickRepliesScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const [list, setList] = useState(getQuickReplies);
  const [text, setText] = useState('');
  const save = (next: string[]) => { setList(next); setQuickReplies(next); };
  const move = (i: number, d: number) => { const n = [...list]; [n[i], n[i + d]] = [n[i + d], n[i]]; save(n); };
  const icon = (label: string, onPress: () => void, node: React.ReactNode, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }}>{node}</Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Quick replies" onBack={() => navigation.goBack()} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled">
        <SectionLabel>{`Your replies · ${list.length} of ${QUICK_REPLY_LIMIT}`}</SectionLabel>
        <Group>
          {list.map((r, i) => (
            <View key={`${r}${i}`} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: 4, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderTopColor: c.hairline }}>
              {icon(`Delete reply: ${r}`, () => save(list.filter((_, j) => j !== i)), <X size={20} color={c.error} />)}
              <Text style={{ flex: 1, color: c.textPrimary, fontSize: 15.5, paddingVertical: 12 }}>{r}</Text>
              {icon('Move up', () => move(i, -1), <ArrowUp size={18} color={c.textSecondary} />, i === 0)}
              {icon('Move down', () => move(i, 1), <ArrowDown size={18} color={c.textSecondary} />, i === list.length - 1)}
            </View>
          ))}
        </Group>
        {list.length < QUICK_REPLY_LIMIT ? (
          <View style={{ padding: 14, gap: 10 }}>
            <TextInput value={text} onChangeText={setText} placeholder="Add a reply" placeholderTextColor={c.placeholder} accessibilityLabel="New quick reply" maxLength={120} style={{ backgroundColor: c.cardBg, color: c.textPrimary, borderRadius: 14, paddingHorizontal: 14, minHeight: 48, fontSize: 16 }} />
            <Button title="Add" variant="secondary" disabled={!text.trim()} onPress={() => { save([...list, text.trim()]); setText(''); }} />
          </View>
        ) : null}
        <Text style={{ marginHorizontal: 30, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>Tapping a reply fills the message box. It does not send. Quick replies are stored on your phone.</Text>
      </KeyboardAwareScrollView>
    </View>
  );
}

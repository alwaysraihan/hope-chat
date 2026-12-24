import React, { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ChevronRight, Lock, X } from 'lucide-react-native';
import { createMMKV } from 'react-native-mmkv';

import { useColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { backupCopy } from '../i18n/backupCopy';
import { historyState, onHistoryState } from '../services/e2ee/archive';

const store = createMMKV({ id: 'hopechat-history-notice-v1' });

/** On the chat list of a new phone: earlier encrypted messages need the backup password. Closing it leaves the Settings row. */
const HistoryNotice: React.FC = () => {
  const c = useColors();
  const t = backupCopy(useLanguage().lang);
  const navigation = useNavigation<any>();
  const state = useSyncExternalStore(onHistoryState, historyState);
  const [closed, setClosed] = useState(() => store.getString('closed') ?? '');
  if ((state !== 'locked' && state !== 'waiting') || closed === state) return null;
  return (
    <View style={[s.card, { backgroundColor: c.surface2 }]}>
      <Pressable style={s.main} accessibilityRole="button" onPress={() => navigation.navigate('EncryptionSetup')}>
        <Lock size={20} color={c.primary} />
        <View style={s.grow}>
          <Text style={[s.title, { color: c.textPrimary }]}>{t.noticeTitle}</Text>
          <Text style={[s.sub, { color: c.textSecondary }]}>
            {state === 'locked' ? t.noticeLocked : t.noticeWaiting}
          </Text>
        </View>
        <ChevronRight size={18} color={c.textSecondary} />
      </Pressable>
      <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" onPress={() => { store.set('closed', state); setClosed(state); }}>
        <X size={18} color={c.textSecondary} />
      </Pressable>
    </View>
  );
};
export default HistoryNotice;

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginVertical: 8, padding: 14, borderRadius: 18 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 13, lineHeight: 18, marginTop: 1 },
});

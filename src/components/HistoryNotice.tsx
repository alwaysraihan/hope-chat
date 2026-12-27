import React, { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ChevronRight, KeyRound, Lock, X } from 'lucide-react-native';
import { createMMKV } from 'react-native-mmkv';

import { useColors } from '../context/ThemeContext';
import { IconTile } from '../ui/IconTile';
import { Press } from '../ui/motion';
import { useLanguage } from '../context/LanguageContext';
import { backupCopy } from '../i18n/backupCopy';
import { historyState, onHistoryState } from '../services/e2ee/archive';

const store = createMMKV({ id: 'hopechat-history-notice-v1' });

/**
 * Chat list, no backup yet: stays until there is one, because losing the phone then loses the encrypted chats.
 * Chat list, new phone: earlier messages need the backup password. Can be closed; the Settings row stays.
 * `inChat`: the same offer inside a chat whose earlier messages cannot be read here, also after closing the other one.
 */
const HistoryNotice: React.FC<{ inChat?: boolean }> = ({ inChat }) => {
  const c = useColors();
  const t = backupCopy(useLanguage().lang);
  const navigation = useNavigation<any>();
  const state = useSyncExternalStore(onHistoryState, historyState);
  const [closed, setClosed] = useState(() => (inChat ? '' : store.getString('closed') ?? ''));
  const restore = state === 'locked' || state === 'waiting';
  const setUp = !inChat && (state === 'unset' || state === 'device');
  if (!setUp && (!restore || closed === state)) return null;
  const Icon = setUp ? KeyRound : Lock;
  return (
    <View style={[s.card, { backgroundColor: inChat ? c.surface2 : c.surface }]}>
      <Press scale={0.985} style={s.main} accessibilityRole="button" onPress={() => navigation.navigate('EncryptionSetup')}>
        <IconTile color={c.primary} size={42} round={13}><Icon size={21} color="#FFFFFF" strokeWidth={2.1} /></IconTile>
        <View style={s.grow}>
          <Text style={[s.title, { color: c.textPrimary }]}>{setUp ? t.noticeSetTitle : t.noticeTitle}</Text>
          <Text style={[s.sub, { color: c.textSecondary }]}>
            {state === 'unset' ? t.noticeUnset : state === 'device' ? t.noticeDevice : state === 'locked' ? t.noticeLocked : t.noticeWaiting}
          </Text>
        </View>
        {setUp ? <ChevronRight size={18} color={c.textTertiary} /> : null}
      </Press>
      {restore ? (
        <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" onPress={() => { if (!inChat) store.set('closed', state); setClosed(state); }}>
          <X size={18} color={c.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
};
export default HistoryNotice;

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginVertical: 8, paddingVertical: 12, paddingLeft: 12, paddingRight: 14, borderRadius: 18 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  title: { fontSize: 15.5, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 13, lineHeight: 18, marginTop: 2 },
});

import React, { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ActivityIndicator,
} from 'react-native';
import { Info, Timer } from 'lucide-react-native';
import { NavHeader, Group, Row } from '../ui';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useColors } from '../hooks/useColors';
import Radio from '../components/Radio';
import type { RootStackNavigatorParamList } from '../types/navigators';
import {
  initialDisappearingTtlSec,
  setDisappearingForConversation,
  setDisappearingGlobal,
} from '../services/chatPrefs';
import { patchConversationDisappearing } from '../services/userSettingsService';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'DisappearingMessages'>;

const OPTIONS = [
  { id: 'off',  label: 'Off',      sublabel: 'Messages will not disappear',        seconds: 0 },
  { id: '24h',  label: '24 hours', sublabel: 'Messages disappear after 1 day',     seconds: 86400 },
  { id: '7d',   label: '7 days',   sublabel: 'Messages disappear after 1 week',    seconds: 604800 },
  { id: '90d',  label: '90 days',  sublabel: 'Messages disappear after 3 months',  seconds: 7776000 },
];

const DisappearingMessagesScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const conversationId = route.params?.conversationId;
  const token = useAppSelector(selectAuthToken);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState(() => {
    const ttl = initialDisappearingTtlSec(conversationId);
    return OPTIONS.find(o => o.seconds === ttl)?.id ?? 'off';
  });

  const styles = useMemo(() => StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colorss.background },
    hero: { alignItems: 'center', paddingHorizontal: 30, paddingTop: 10, paddingBottom: 18 },
    heroIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colorss.cardBg, alignItems: 'center', justifyContent: 'center' },
    heroText: { fontSize: 14.5, color: colorss.textSecondary, marginTop: 10, lineHeight: 21, textAlign: 'center' },
    hint: { flexDirection: 'row', gap: 6, marginHorizontal: 30, marginTop: 10 },
    hintText: { flex: 1, fontSize: 13, lineHeight: 19, color: colorss.textSecondary },
  }), [colorss]);

  const applySelection = useCallback(async (id: string) => {
    setSelected(id);
    const sec = OPTIONS.find(o => o.id === id)?.seconds ?? 0;
    if (conversationId) {
      setDisappearingForConversation(conversationId, sec);
      if (token) { setSaving(true); await patchConversationDisappearing(conversationId, sec, token); setSaving(false); }
    } else {
      setDisappearingGlobal(sec);
    }
  }, [conversationId, token]);

  const selectedOption = OPTIONS.find(o => o.id === selected);

  return (
    <View style={styles.safeArea}>
      <NavHeader
        title="Disappearing messages"
        onBack={() => navigation.goBack()}
        right={saving ? <ActivityIndicator size="small" color={colorss.primary} /> : undefined}
      />
      <View style={styles.hero}>
        <View style={styles.heroIcon}><Timer size={30} color={colorss.primary} /></View>
        <Text style={styles.heroText}>
          {conversationId
            ? 'New messages in this chat disappear for both of you after the time you choose. Messages sent before you turn it on stay.'
            : 'Set a default timer for all new chats. Messages sent before you turn it on stay.'}
        </Text>
      </View>

      <Group>
        {OPTIONS.map((opt, i) => {
          const active = selected === opt.id;
          return (
            <Row
              key={opt.id}
              first={i === 0}
              title={opt.label}
              subtitle={opt.sublabel}
              onPress={() => applySelection(opt.id)}
              right={<Radio selected={active} onPress={() => applySelection(opt.id)} />}
              chevron={false}
            />
          );
        })}
      </Group>

      <View style={styles.hint}>
        <Info size={14} color={colorss.textSecondary} style={{ marginTop: 3 }} />
        <Text style={styles.hintText}>
          {selectedOption && selectedOption.id !== 'off'
            ? `New messages will disappear after ${selectedOption.label}. `
            : ''}
          People can still take screenshots or forward a message before it disappears.
        </Text>
      </View>
    </View>
  );
};

export default DisappearingMessagesScreen;

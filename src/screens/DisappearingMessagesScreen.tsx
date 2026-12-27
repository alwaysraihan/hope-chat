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
import { DeviceEventEmitter } from 'react-native';
import {
  initialDisappearingTtlSec,
  setDisappearingForConversation,
  setDisappearingGlobal,
} from '../services/chatPrefs';
import { saveServerTimer } from '../services/userSettingsService';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import {
  applyTimerMessage,
  buildTimerText,
  DISAPPEARING_CHANGED_EVENT,
  readChatTimer,
  timerKey,
} from '../services/disappearing';
import { sealTextForChat } from '../services/e2ee/sealForChat';
import { cachePlaintext } from '../services/e2ee/sessionStore';
import { sendHopenityChatMessageResult } from '../services/chatService';
import { Toast } from '../components/Toast';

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
  const isGroup = !!route.params?.isGroup;
  const peerUserId = route.params?.peerUserId;
  const useV2 = isGroup || !route.params?.isV1Chat;
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState(() => {
    // The timer both phones agreed on wins over this phone's older setting.
    const synced = conversationId ? readChatTimer(timerKey(conversationId, useV2)) : null;
    const ttl = synced ? synced.seconds : initialDisappearingTtlSec(conversationId);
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
    if (saving || id === selected) return;
    const sec = OPTIONS.find(o => o.id === id)?.seconds ?? 0;
    if (!conversationId) {
      setSelected(id);
      setDisappearingGlobal(sec);
      return;
    }
    // A chat's timer is shared: it changes for both people by sending a timer
    // message into the chat, encrypted like any other message.
    const localUserId = String(profile?.userId ?? '').trim();
    if (!token || !localUserId || localUserId === 'me' || (!isGroup && !peerUserId)) {
      Toast.error("Couldn't change the timer. Open the chat and try again.");
      return;
    }
    const previous = selected;
    setSelected(id);
    setSaving(true);
    try {
      const plain = buildTimerText(sec);
      const wire = await sealTextForChat({
        token,
        chatId: conversationId,
        isGroup,
        localUserId,
        peerUserId: peerUserId ?? null,
        plain,
      });
      const res = wire == null ? null : await sendHopenityChatMessageResult(conversationId, wire, token, null, useV2, null, null, null, { stays: true });
      if (!res?.message) {
        setSelected(previous);
        Toast.error(res?.refusal?.message || "Couldn't change the timer. Check your connection and try again.");
        return;
      }
      const sentAt = res.message.createdAt ? new Date(res.message.createdAt).getTime() : Date.now();
      // Sealed for the other phones only: this one keeps its own copy.
      if (res.message.id != null && wire !== plain) cachePlaintext(String(res.message.id), plain, { chat: String(conversationId) });
      applyTimerMessage(timerKey(conversationId, useV2), sec, sentAt);
      // The synced timer replaces this phone's old per-chat setting.
      setDisappearingForConversation(conversationId, 0);
      DeviceEventEmitter.emit(DISAPPEARING_CHANGED_EVENT, conversationId);
      // Keep the server's copy of the setting in step (v2 chats only; the
      // v1 route does not exist and v1/v2 ids collide).
      if (useV2) saveServerTimer(conversationId, { seconds: sec, messageId: res.message.id, since: sentAt }, token);
    } catch {
      setSelected(previous);
      Toast.error("Couldn't change the timer. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }, [conversationId, token, profile?.userId, isGroup, peerUserId, useV2, saving, selected]);

  const selectedOption = OPTIONS.find(o => o.id === selected);

  return (
    <View style={styles.safeArea}>
      <NavHeader
        title="Disappearing Messages"
        onBack={() => navigation.goBack()}
        right={saving ? <ActivityIndicator size="small" color={colorss.primary} /> : undefined}
      />
      <View style={styles.hero}>
        <View style={styles.heroIcon}><Timer size={30} color={colorss.primary} /></View>
        <Text style={styles.heroText}>
          {conversationId
            ? 'New messages in this chat disappear from the chat for everyone after the time you choose. Everyone sees when the timer changes. Messages sent before you turn it on stay.'
            : 'A default timer for chats that have no timer of their own. It applies on this phone only, to messages sent after you turn it on.'}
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

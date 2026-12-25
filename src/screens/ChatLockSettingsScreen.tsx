import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Bell, Clock, Eye, KeyRound, Lock, LockOpen, ScanFace } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Group, NavHeader, Row, type } from '../ui';
import { useT } from '../hooks/useT';
import { useChats } from '../context/ChatsContext';
import { Dialog } from '../components/AppDialog';
import { Note } from '../components/privacy/parts';
import { Toast } from '../components/Toast';
import { useBiometrics } from '../components/privacy/useBiometrics';
import {
  AUTO_LOCK_OPTIONS, BIOMETRIC_UNAVAILABLE_TEXT, CAMERA_FACE_TEXT, disableBiometric, enableBiometric, findChat, getChatLock, isChatUnlocked, updateChatLock, usePrivacyVersion,
} from '../services/v2/chatLock';

type Props = { navigation: any; route: { params: { chatId: string; chatName: string } } };

/** Route 'ChatLockSettings': change passcode, Face ID (off, unavailable), auto-lock, main list, notifications, remove. */
export default function ChatLockSettingsScreen({ navigation, route }: Props) {
  const c = useColors();
  usePrivacyVersion();
  const bio = useBiometrics();
  const t = useT();
  const { conversations } = useChats();
  const { chatId, chatName } = route.params;
  const lock = getChatLock(chatId);
  // Reachable from the lock screen: nothing that weakens the lock changes without the passcode.
  const unlocked = isChatUnlocked(chatId);
  const needCode = () => navigation.navigate('ChatUnlock', { chatId, chatName, avatarUrl: findChat(conversations, chatId)?.avatarUrl ?? undefined });
  if (!lock) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title="Chat Lock" onBack={() => navigation.goBack()} />
        <Note>This chat isn't locked.</Note>
      </View>
    );
  }
  const toggleBio = async (on: boolean) => {
    if (on) {
      if (await enableBiometric(chatId)) updateChatLock(chatId, { biometric: true });
      else Toast.info("Couldn't turn on " + bio.label + '. The passcode still works.');
    } else {
      await disableBiometric(chatId);
      updateChatLock(chatId, { biometric: false });
    }
  };
  const idx = AUTO_LOCK_OPTIONS.findIndex(o => o.value === lock.autoLock);
  const cycleAutoLock = () => updateChatLock(chatId, { autoLock: AUTO_LOCK_OPTIONS[(idx + 1) % AUTO_LOCK_OPTIONS.length].value });
  const since = new Date(lock.since).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const gate = (purpose: 'change' | 'remove') => navigation.navigate('ChatUnlock', { chatId, chatName, purpose });
  const confirmRemove = () =>
    Dialog.alert(
      `Remove the lock from ${chatName}?`,
      "Previews and names will show in the list and in notifications again. Your messages aren't touched. You'll confirm with your passcode first.",
      [
        { text: 'Keep lock', style: 'cancel' },
        { text: 'Remove lock', style: 'destructive', onPress: () => gate('remove') },
      ],
    );
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Chat Lock" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={{ alignItems: 'center', paddingBottom: 14 }}>
          <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.primaryTint, alignItems: 'center', justifyContent: 'center' }}>
            <Lock size={30} color={c.primaryStrong} />
          </View>
          <Text accessibilityRole="header" style={[type.title, { color: c.textPrimary, marginTop: 10 }]}>{`${chatName} is locked`}</Text>
          <Text style={[type.sub, { color: c.textSecondary }]}>{`Since ${since} · ${lock.len}-digit passcode`}</Text>
        </View>
        <Group>
          <Row first icon={<KeyRound size={18} color="#fff" />} iconBg="#7C5CFF" title="Change Passcode" onPress={() => gate('change')} />
          <Row icon={<ScanFace size={18} color="#fff" />} iconBg="#0A84FF" title={bio.ready && !bio.available ? 'Face ID / Fingerprint' : bio.label[0].toUpperCase() + bio.label.slice(1)} subtitle={bio.available ? (bio.camera ? CAMERA_FACE_TEXT : 'Opens the chat without typing. The passcode always works.') : bio.ready ? BIOMETRIC_UNAVAILABLE_TEXT : undefined} toggle={{ value: !!lock.biometric && bio.available, onChange: v => void toggleBio(v), disabled: !bio.available || !unlocked }} />
          <Row icon={<Clock size={18} color="#fff" />} iconBg="#3A3A44" title="Lock Again" value={AUTO_LOCK_OPTIONS[Math.max(idx, 0)].label} onPress={unlocked ? cycleAutoLock : needCode} />
          <Row icon={<Eye size={18} color="#fff" />} iconBg="#1FB37A" title="Show in Main Chat List" subtitle="Off keeps it only in the Locked chats folder" toggle={{ value: lock.showInList, onChange: v => updateChatLock(chatId, { showInList: v }), disabled: !unlocked }} />
          <Row icon={<Bell size={18} color="#fff" />} iconBg="#FF9F0A" title="Notifications from This Chat" onPress={() => navigation.navigate('ChatLockNotifications', { chatName })} />
        </Group>
        {!unlocked ? (
          <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
            <Button title={t.lock_unlock_to_change} variant="secondary" onPress={needCode} />
          </View>
        ) : null}
        <Note grouped>If you forget the passcode, reset it with your Hopenity password. Your messages are kept. This is a screen lock, not extra encryption.</Note>
        <View style={{ height: 18 }} />
        <Group>
          <Row first icon={<LockOpen size={18} color="#fff" />} iconBg="#FF3B4E" title="Remove Lock" destructive onPress={confirmRemove} chevron={false} />
        </Group>
      </ScrollView>
    </View>
  );
}

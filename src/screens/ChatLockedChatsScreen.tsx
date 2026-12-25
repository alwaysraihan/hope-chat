import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { FolderLock, Lock, Settings } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Avatar, EmptyState, Group, NavHeader, Row, type } from '../ui';
import { useChats } from '../context/ChatsContext';
import { Note } from '../components/privacy/parts';
import { useOpenChat } from '../components/privacy/useOpenChat';
import { isChatLocked, isChatUnlocked, lockKeyOf, lockedChatIds, rawChatId, usePrivacyVersion } from '../services/v2/chatLock';

type Props = { navigation: any };

/** Route 'ChatLockedChats': the Locked chats folder, plus per-chat Lock settings. */
export default function ChatLockedChatsScreen({ navigation }: Props) {
  const c = useColors();
  usePrivacyVersion();
  const { conversations } = useChats();
  const open = useOpenChat(navigation);
  const ids = lockedChatIds();
  const chats = useMemo(() => conversations.filter(x => isChatLocked(lockKeyOf(x))), [conversations, ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const missing = new Set(ids.map(rawChatId).filter(id => !chats.some(x => String(x.id) === id))).size;
  return (
    <View style={{ flex: 1, backgroundColor: ids.length === 0 ? c.background : c.cardBg }}>
      <NavHeader background={ids.length === 0 ? c.background : c.cardBg} title="Locked Chats" onBack={() => navigation.goBack()} />
      {ids.length === 0 ? (
        <EmptyState icon={<FolderLock size={36} color={c.textSecondary} />} title="No locked chats" body="Open a chat's info and choose Lock chat." />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
          <Text style={[type.sub, { color: c.textSecondary, paddingHorizontal: 20, paddingBottom: 12, lineHeight: 20 }]}>Each chat has its own passcode. A chat locks again after the time set in its Lock settings.</Text>
          <Group>
            {chats.map((ch, i) => {
              const unlocked = isChatUnlocked(lockKeyOf(ch));
              return (
                <Row
                  key={lockKeyOf(ch)}
                  first={i === 0}
                  icon={<Avatar uri={ch.avatarUrl} name={ch.name} size={32} />}
                  title={ch.name}
                  subtitle={unlocked ? ch.preview : 'Locked chat'}
                  right={unlocked ? undefined : <Lock size={16} color={c.textSecondary} />}
                  onPress={() => open(ch)}
                />
              );
            })}
          </Group>
          {missing > 0 ? <Note grouped>{`${missing} locked chat${missing === 1 ? ' isn' : 's aren'}'t loaded in your chat list yet.`}</Note> : null}
          <View style={{ height: 14 }} />
          <Group>
            {chats.map((ch, i) => (
              <Row key={lockKeyOf(ch)} first={i === 0} icon={<Settings size={18} color="#fff" />} iconBg="#8E8E99" title={chats.length > 1 ? `Lock Settings: ${ch.name}` : 'Lock Settings'} subtitle="Passcode, Face ID, auto-lock" onPress={() => navigation.navigate('ChatLockSettings', { chatId: lockKeyOf(ch), chatName: ch.name })} />
            ))}
          </Group>
          <Note grouped>Locked chats in your main list show only a lock. You can change that in each chat's Lock settings.</Note>
        </ScrollView>
      )}
    </View>
  );
}

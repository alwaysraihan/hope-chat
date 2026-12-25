import React, { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { EyeOff, Info, Lock, TriangleAlert } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, NavHeader } from '../ui';
import { BottomBar, PointRow } from '../components/privacy/parts';
import { isChatLocked } from '../services/v2/chatLock';

type Props = { navigation: any; route: { params: { chatId: string; chatName: string } } };

/** Route 'ChatLockIntro': what locking does and does not do, before any passcode is set. */
export default function ChatLockIntroScreen({ navigation, route }: Props) {
  const c = useColors();
  const { chatId, chatName } = route.params;
  useEffect(() => {
    if (isChatLocked(chatId)) navigation.replace('ChatLockSettings', { chatId, chatName });
  }, [chatId, chatName, navigation]);
  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      <NavHeader background={c.cardBg} title="Lock This Chat" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 12 }}>
        <PointRow bg="#3A3A44" icon={<Lock size={18} color="#fff" />} title="Needs a passcode to open" body={`Only ${chatName}'s chat. Your other chats stay as they are.`} />
        <PointRow bg="#0A84FF" icon={<EyeOff size={18} color="#fff" />} title="Keeps it private on your screen" body="The list shows a lock instead of a preview, and notifications only say “New message”. Calls still show who is calling." />
        <PointRow bg="#0F8A5F" icon={<Info size={18} color="#fff" />} title="Nothing is deleted" body={`Messages stay safe on this phone. ${chatName} isn't told, and calls still ring.`} />
        <PointRow bg="#B45309" icon={<TriangleAlert size={18} color="#fff" />} title="It's a screen lock, not extra encryption" body="It keeps people who borrow your phone out. It can't protect a phone that someone else has already unlocked." />
      </ScrollView>
      <BottomBar>
        <Button title="Set a passcode" onPress={() => navigation.replace('ChatLockSetup', { chatId, chatName, mode: 'new' })} />
        <Button title="Not now" variant="secondary" onPress={() => navigation.goBack()} />
      </BottomBar>
    </View>
  );
}

import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { EyeOff } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NOTIFICATION_PENDING_TEXT, NOTIFICATION_REWRITE_READY } from '../services/v2/chatLock';

type Props = { navigation: any; route: { params?: { chatName?: string } } };

const INK = '#FFFFFF';
const CARD = 'rgba(255,255,255,0.2)';

function Label({ children }: { children: string }) {
  return <Text style={{ fontSize: 12.5, fontWeight: '600', paddingHorizontal: 22, paddingTop: 12, paddingBottom: 6, color: INK, opacity: 0.9 }}>{children}</Text>;
}

function Card({ title, body }: { title: string; body?: string }) {
  return (
    <View style={{ marginHorizontal: 14, marginBottom: 6, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, backgroundColor: CARD }}>
      <Text style={{ fontSize: 12.5, color: INK, opacity: 0.85 }}>HOPECHAT · now</Text>
      <Text style={{ fontSize: 15, fontWeight: '700', color: INK, marginTop: 4 }}>{title}</Text>
      {body ? <Text style={{ fontSize: 14.5, color: INK }}>{body}</Text> : null}
    </View>
  );
}

/** Route 'ChatLockNotifications': a lock-screen view of what each kind of chat shows. */
export default function ChatLockNotificationsScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const now = new Date();
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const time = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const name = route.params?.chatName;
  return (
    <View style={{ flex: 1, backgroundColor: '#3A2150' }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 34, paddingBottom: 110 }}>
        <View style={{ alignItems: 'center' }}>
          <Text style={{ fontSize: 17, fontWeight: '600', color: INK, opacity: 0.9 }}>{date}</Text>
          <Text style={{ fontSize: 78, lineHeight: 84, fontWeight: '700', letterSpacing: -2, color: INK }}>{time}</Text>
        </View>
        <View style={{ height: 24 }} />
        {!NOTIFICATION_REWRITE_READY ? (
          <Text style={{ fontSize: 14, lineHeight: 20, color: INK, paddingHorizontal: 22, paddingBottom: 6 }}>{`Preview of the plan. ${NOTIFICATION_PENDING_TEXT} Until then notifications still show the name.`}</Text>
        ) : null}
        <Label>Normal chat</Label>
        <Card title="Contact name" body="A sample message" />
        <Label>{`Locked chat${name ? ` (${name})` : ''}`}</Label>
        <Card title="New message" />
        <Label>Hidden chat</Label>
        <View style={{ marginHorizontal: 14, padding: 14, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.6)', flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <EyeOff size={20} color={INK} />
          <Text style={{ flex: 1, fontSize: 14, color: INK }}>No notification at all. The message waits for you.</Text>
        </View>
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, 12) + 16, alignItems: 'center' }}>
        <Pressable onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Back to the app" style={{ minHeight: 44, paddingHorizontal: 22, borderRadius: 22, backgroundColor: CARD, justifyContent: 'center' }}>
          <Text style={{ color: INK, fontWeight: '600', fontSize: 15 }}>Back to the app</Text>
        </Pressable>
      </View>
    </View>
  );
}

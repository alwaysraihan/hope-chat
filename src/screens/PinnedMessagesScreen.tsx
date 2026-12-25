import PlaceText from '../components/location/PlaceText';
import { visibleText } from '../services/visibleText';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Clock, Lock, Pin as PinIcon } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { Avatar, Button, EmptyState, ErrorState, Group, NavHeader, type } from '../ui';
import { Dialog } from '../components/AppDialog';
import { Toast } from '../components/Toast';
import { callSocket } from '../services/callSocket';
import { fetchGroupInfo } from '../services/groupService';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { normalizeChatUserId } from '../utils/chatUserId';
import { expiryLabel, fetchPins, scopeLabel, unpinAll, unpinMessage, type Pin } from '../services/v2/pinnedMessages';

/**
 * grppinned, grpdmpinned, grpunpin, grpunpinall, grppinnedempty.
 * Route: PinnedMessages { chatId?: string; kind?: 'DM' | 'GROUP'; canUnpin?: boolean; isV1Chat?: boolean; peerUserId?: string }
 * Tapping a pin goes back to the thread with `jumpToMessageId` (the thread scrolls to it).
 */
const PinnedMessagesScreen = ({ navigation, route }: any) => {
  const c = useColors();
  const { chatId = '', kind = 'DM', canUnpin = true, isV1Chat: v1 = false, peerUserId } = route.params ?? {};
  const [pins, setPins] = useState<Pin[] | null>(null);
  const [failed, setFailed] = useState(false);
  const token = useAppSelector(selectAuthToken);
  const myId = normalizeChatUserId(useAppSelector(selectHopenityProfile)?.userId);
  // Pins carry names only, so a group's photos come from its member list.
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    if (kind !== 'GROUP' || !token) return;
    void fetchGroupInfo(String(chatId), token).then(g => g && setPhotos(Object.fromEntries(g.members.flatMap(m => (m.name && m.image ? [[m.name, m.image]] : [])))));
  }, [chatId, kind, token]);
  const pinnedBy = (p: Pin) => (p.pinnedById && myId && normalizeChatUserId(p.pinnedById) === myId ? 'you' : p.pinnedByName);
  const load = useCallback(() => fetchPins(chatId, peerUserId, v1).then(r => { if (r.ok) { setPins(r.pins); setFailed(false); } else setFailed(true); }), [chatId, peerUserId, v1]);
  useFocusEffect(useCallback(() => {
    void load();
    return callSocket.onMessagePinned(e => { if (e.chatId === chatId && e.v1 === v1) void load(); });
  }, [load, chatId, v1]));

  const unpin = (p: Pin) => Dialog.alert('Unpin this message?', `It stays in the chat and just leaves the pinned list${p.scope === 'SELF' ? '' : ' for everyone'}.`, [
    { text: 'Unpin', style: 'destructive', onPress: async () => { (await unpinMessage(chatId, p.messageId, v1)) ? void load() : Toast.error("Couldn't unpin. Try again"); } },
    { text: 'Cancel', style: 'cancel' },
  ]);
  const clear = () => Dialog.alert(pins?.length === 1 ? 'Unpin this message?' : `Unpin all ${pins?.length} messages?`, `The messages stay in the chat. Only the pins are removed${kind === 'GROUP' ? ' for everyone' : ''}.`, [
    { text: 'Unpin all', style: 'destructive', onPress: async () => { (await unpinAll(chatId, v1)) ? void load() : Toast.error("Couldn't unpin. Try again"); } },
    { text: 'Cancel', style: 'cancel' },
  ]);
  // The thread is directly underneath: go back to it rather than opening a second one.
  const jump = (p: Pin) => navigation.popTo('Inbox', { jumpToMessageId: p.messageId }, { merge: true });

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Pinned Messages" onBack={() => navigation.goBack()} />
      {!pins && failed ? <ErrorState onRetry={() => { setFailed(false); void load(); }} /> : !pins ? <ActivityIndicator style={{ marginTop: 40 }} color={c.primary} /> : pins.length === 0 ? (
        <EmptyState icon={<PinIcon size={34} color={c.textSecondary} />} title="Nothing pinned" body="Press and hold a message, then choose Pin to keep it at the top of this chat."
          action={<Button title="Back to chat" variant="secondary" onPress={() => navigation.goBack()} />} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <Group style={{ marginTop: 8 }}>
            {pins.map((p, i) => (
              <View key={p.messageId} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hairline }}>
                <Avatar uri={photos[p.senderName]} name={p.senderName} size={40} />
                <Pressable accessibilityRole="button" accessibilityLabel={`${p.senderName}: ${visibleText(p.text)}. Go to message`} onPress={() => jump(p)} style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>{p.senderName}</Text>
                  <PlaceText source={p.text} style={{ fontSize: 15, color: c.textPrimary, marginTop: 2 }} numberOfLines={3} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                    {p.scope === 'SELF' ? <Lock size={12} color={c.textSecondary} /> : <Clock size={12} color={c.textSecondary} />}
                    <Text style={[type.caption, { color: c.textSecondary, flex: 1 }]}>{`${kind === 'DM' ? scopeLabel(p) : `Pinned by ${pinnedBy(p)}`} · ${expiryLabel(p.expiresAt)}`}</Text>
                  </View>
                </Pressable>
                {canUnpin || p.scope === 'SELF' ? <Button title="Unpin" size="sm" variant="secondary" onPress={() => unpin(p)} style={{ minWidth: 64 }} /> : null}
              </View>
            ))}
          </Group>
          <Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 30, marginTop: 8 }]}>
            {kind === 'DM' ? '“Only you” pins are private. The other person is never told about them.' : 'Pinned for everyone. Only admins who have the pin right can unpin.'}
          </Text>
          {canUnpin ? <View style={{ padding: 16 }}><Button title="Unpin all" variant="secondary" onPress={clear} /></View> : null}
        </ScrollView>
      )}
    </View>
  );
};
export default PinnedMessagesScreen;

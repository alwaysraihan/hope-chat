import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import FastImage from '@d11/react-native-fast-image';
import { IC_PROFILE } from '../assets';
import BackHeader from '../components/BackHeader';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackNavigatorParamList } from '../types/navigators';
import { useColors } from '../hooks/useColors';
import { useChats } from '../context/ChatsContext';
import { useAppSelector } from '../hooks/redux';
import { selectHopenityProfile, selectAuthToken } from '../redux/features/auth/authSlice';
import { fetchNicknames, saveNickname } from '../services/userSettingsService';
import { getLocalNickname, setLocalNickname } from '../services/nicknameCache';
import { nicknameLineText, sendChatInfoLine } from '../services/chatInfoLines';
import { callSocket } from '../services/callSocket';
import { fetchGroupInfo } from '../services/groupService';
import { Toast } from '../components/Toast';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'Nicknames'>;

type Participant = {
  userId: string;
  name: string;
  image: string | null;
};

const NicknamesScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const styles = useMemo(() => StyleSheet.create({
    container: { flex: 1, backgroundColor: colorss.background },
    headerWrapper: { marginBottom: 4 },
    info: { color: colorss.textSecondary, fontSize: 13, lineHeight: 18, paddingHorizontal: 20, paddingBottom: 12 },
    contentContainer: { paddingBottom: 20 },
    itemContainer: {
      flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, gap: 12,
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colorss.border,
    },
    avatar: { width: 46, height: 46, borderRadius: 23 },
    itemText: { flex: 1 },
    title: { fontSize: 15, fontWeight: '600', color: colorss.textPrimary },
    subtitle: { marginTop: 2, fontSize: 13, color: colorss.textSecondary },
    empty: { paddingVertical: 40, alignItems: 'center', paddingHorizontal: 32 },
    emptyText: { color: colorss.textSecondary, textAlign: 'center', lineHeight: 20 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
    modalContainer: { width: '100%', backgroundColor: colorss.cardBg, borderRadius: 16, padding: 22 },
    modalTitle: { fontSize: 17, fontWeight: '700', color: colorss.textPrimary, marginBottom: 6 },
    modalSubtitle: { fontSize: 13, color: colorss.textSecondary, marginBottom: 16 },
    input: { borderBottomWidth: 1.5, borderBottomColor: colorss.accent, fontSize: 16, color: colorss.textPrimary, paddingVertical: 6, marginBottom: 8 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 20, gap: 8 },
    actionBtn: { paddingVertical: 8, paddingHorizontal: 12 },
    actionText: { fontSize: 15, fontWeight: '600' },
    savingIndicator: { marginLeft: 8 },
  }), [colorss]);

  const conversationId = route.params?.conversationId ?? '';
  const profile = useAppSelector(selectHopenityProfile);
  const token = useAppSelector(selectAuthToken);
  const myUserId = profile?.userId ?? '';
  const asPage = !!useAppSelector(s => s.auth.activePage);
  const { conversations, setConversations } = useChats();
  const conv = conversations.find(c => c.id === conversationId);
  const isGroup = !!conv?.isGroup;
  // Groups and v2-native DMs are ChatThreads — see sharedPrefScope.
  const isV2 = !!conv && (conv.isGroup || !conv.isV1Chat);

  // Group members come from the group endpoint; the list row carries none.
  // Groups used to return [] here, so the screen said "No participants found"
  // and nicknames could not be set in any group.
  const [groupMembers, setGroupMembers] = useState<Participant[]>([]);
  useEffect(() => {
    if (!isGroup || !conversationId || !token) return;
    let cancelled = false;
    fetchGroupInfo(conversationId, token)
      .then(info => {
        if (cancelled || !info) return;
        setGroupMembers(
          (info.members ?? [])
            .filter(m => !!m.userId)
            .map(m => ({
              userId: String(m.userId),
              name: m.userId === myUserId ? profile?.displayName ?? 'You' : m.name ?? 'Member',
              image: m.image ?? null,
            })),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isGroup, conversationId, token, myUserId, profile?.displayName]);

  const participants = useMemo<Participant[]>(() => {
    if (!conv) return [];
    if (conv.isGroup) return groupMembers;
    const list: Participant[] = [];
    if (conv.peerUserId && conv.peerUserId !== myUserId) {
      list.push({
        userId: conv.peerUserId,
        name: conv.name,
        image: conv.avatarUrl ?? null,
      });
    }
    // Own row: nicknames are shared, so the nickname the peer set for you has to
    // be visible (and editable) on your side too.
    if (myUserId) {
      list.push({
        userId: myUserId,
        name: profile?.displayName ?? 'You',
        image: profile?.avatarUrl ?? null,
      });
    }
    return list;
  }, [conv, groupMembers, myUserId, profile]);

  // nicknames state: { [userId]: nickname }
  const [nicknames, setNicknamesState] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    participants.forEach(p => {
      const n = getLocalNickname(conversationId, p.userId);
      if (n) map[p.userId] = n;
    });
    return map;
  });

  // Fetch from backend on mount and merge with local cache
  useEffect(() => {
    if (!conversationId || !token) return;
    fetchNicknames(conversationId, token, isV2).then(serverNicks => {
      if (!serverNicks || typeof serverNicks !== 'object') return;
      // Merge: server wins for keys that exist server-side; keep others from local
      setNicknamesState(prev => {
        const merged = { ...prev };
        for (const [uid, nick] of Object.entries(serverNicks)) {
          if (typeof nick === 'string') {
            merged[uid] = nick;
            setLocalNickname(conversationId, uid, nick);
          }
        }
        return merged;
      });
    }).catch(() => {});
  }, [conversationId, token, isV2]);

  // Nicknames are shared by both participants, so the other end's change has to
  // land here live rather than on the next remount.
  useEffect(() => {
    if (!conversationId) return;
    return callSocket.onNicknamesUpdated(({ chatId, nicknames: incoming }) => {
      if (String(chatId) !== String(conversationId)) return;
      setNicknamesState(prev => {
        const merged = { ...prev };
        for (const [uid, nick] of Object.entries(incoming ?? {})) {
          if (typeof nick !== 'string') continue;
          merged[uid] = nick;
          setLocalNickname(conversationId, uid, nick);
        }
        // Entries the peer removed have to disappear here too.
        for (const uid of Object.keys(prev)) {
          if (!(uid in (incoming ?? {}))) {
            delete merged[uid];
            setLocalNickname(conversationId, uid, '');
          }
        }
        return merged;
      });
      setConversations(prevConvs =>
        prevConvs.map(c => {
          if (c.id !== conversationId || c.isGroup) return c;
          const peerNick = c.peerUserId ? incoming?.[c.peerUserId] : undefined;
          return peerNick ? { ...c, name: peerNick } : c;
        }),
      );
    });
  }, [conversationId, setConversations]);

  const [editing, setEditing] = useState<Participant | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const openEdit = useCallback((p: Participant) => {
    setEditing(p);
    setDraft(nicknames[p.userId] ?? '');
  }, [nicknames]);

  const handleSave = useCallback(async () => {
    if (!editing) return;
    const nick = draft.trim();
    const changed = nick !== (nicknames[editing.userId] ?? '');
    setSaving(true);

    // Optimistic local update
    setLocalNickname(conversationId, editing.userId, nick);
    setNicknamesState(prev => ({ ...prev, [editing.userId]: nick }));

    // Only a nickname for the *peer* renames the conversation — renaming the
    // thread after nicknaming yourself would be wrong.
    setConversations(prev => prev.map(c => {
      if (c.id === conversationId && !c.isGroup && c.peerUserId === editing.userId) {
        return { ...c, name: nick || editing.name };
      }
      return c;
    }));

    Keyboard.dismiss();
    setEditing(null);

    // Persist to backend. A silent failure here looked like success on this
    // phone while the other person never saw the nickname.
    if (token) {
      const ok = await saveNickname(conversationId, editing.userId, nick, token, isV2).catch(() => false);
      if (!ok) Toast.error('Could not save nickname. Please try again.');
      else if (changed && !asPage) {
        // As a page, the line would come from the person's own account.
        const target = editing.userId === myUserId ? 'me' : isGroup ? { name: editing.name } : 'peer';
        void sendChatInfoLine(conv, nicknameLineText(target, nick), token, myUserId);
      }
    }
    setSaving(false);
  }, [editing, draft, nicknames, conv, asPage, isGroup, myUserId, conversationId, token, setConversations, isV2]);

  const handleCancel = useCallback(() => {
    Keyboard.dismiss();
    setEditing(null);
  }, []);

  const renderItem = ({ item }: { item: Participant }) => {
    const nick = nicknames[item.userId];
    return (
      <Pressable
        onPress={() => openEdit(item)}
        style={styles.itemContainer}
        android_ripple={{ color: colorss.backgroundDeep }}
      >
        <FastImage
          source={item.image ? { uri: item.image } : IC_PROFILE}
          style={styles.avatar}
          resizeMode={FastImage.resizeMode.cover}
        />
        <View style={styles.itemText}>
          <Text style={styles.title}>{item.name}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {nick ? `Nickname: ${nick}` : 'Tap to set a nickname'}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={participants}
        keyExtractor={item => item.userId}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.headerWrapper}>
            <BackHeader title="Nicknames" navigation={navigation} />
            <Text style={styles.info}>
              Nicknames are shared — everyone in this conversation sees them.
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {conversationId
                ? 'No participants found.'
                : 'Open this screen from inside a chat to set nicknames.'}
            </Text>
          </View>
        }
        contentContainerStyle={styles.contentContainer}
        renderItem={renderItem}
      />

      <Modal visible={editing !== null} transparent animationType="fade" onRequestClose={handleCancel}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <KeyboardAvoidingView behavior="padding" style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <Text style={styles.modalTitle}>
                {editing?.name ? `Nickname for ${editing.name}` : 'Set nickname'}
              </Text>
              <Text style={styles.modalSubtitle}>
                Everyone in this chat will see this nickname. Leave blank to remove.
              </Text>
              <View style={{ alignSelf: 'flex-start', marginBottom: 14 }}>
                <Text style={{ fontSize: 12, color: colorss.textSecondary, marginBottom: 4 }}>
                  {draft.trim() || editing?.name || ''}
                </Text>
                <View style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: colorss.backgroundDeep }}>
                  <Text style={{ color: colorss.textPrimary, fontSize: 15 }}>Hello!</Text>
                </View>
              </View>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Enter a nickname…"
                placeholderTextColor={colorss.placeholder}
                style={styles.input}
                autoFocus
                maxLength={50}
                returnKeyType="done"
                onSubmitEditing={handleSave}
              />
              <View style={styles.actions}>
                <Pressable onPress={handleCancel} style={styles.actionBtn} disabled={saving}>
                  <Text style={[styles.actionText, { color: colorss.textSecondary }]}>Cancel</Text>
                </Pressable>
                <Pressable onPress={handleSave} style={styles.actionBtn} disabled={saving}>
                  {saving ? (
                    <ActivityIndicator size="small" color={colorss.accent} style={styles.savingIndicator} />
                  ) : (
                    <Text style={[styles.actionText, { color: colorss.accent }]}>Save</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
      </Modal>
    </SafeAreaView>
  );
};

export default NicknamesScreen;

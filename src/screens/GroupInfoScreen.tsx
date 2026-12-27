import { reportPickerError } from '../utils/permissions';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { Avatar, Button, Group, NavHeader, Row, SectionLabel } from '../ui';
import { RoleBadge } from '../components/group/RoleBadge';
import { MemberSheets } from '../components/group/MemberSheets';
import { getMutedUntil, muteLabel, roleOf, type Role } from '../services/v2/groupAdmin';
import { AppColors } from '../context/ThemeContext';
import { useColors } from '../hooks/useColors';
import {
  Bell,
  BellOff,
  Camera,
  Search as SearchIcon,
  Lock as LockIcon,
  EyeOff as EyeOffIcon,
  Settings2,
  Image as ImageIcon,
  Link,
  LogOut,
  Palette,
  Users,
  Phone,
  Pin,
  UserPlus,
  Video,
} from 'lucide-react-native';
import QuickActions, { type QuickAction } from '../components/chatinfo/QuickActions';
import { isConversationMuted, setMutedConversation } from '../services/chatPrefs';
import { patchConversationMute } from '../services/userSettingsService';
import { launchImageLibrary } from 'react-native-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';


import { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { startCall } from '../services/startCall';
import { groupCallsOff } from '../services/v2/groupAdmin';
import { useFocusEffect } from '@react-navigation/native';
import {
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import { fetchGroupInfo, GroupInfo, GroupMember, updateGroupInfo, uploadGroupPhoto } from '../services/groupService';
import { normalizeChatUserId } from '../utils/chatUserId';
import { appendGroupSystemMessage } from '../services/offlineCache';

import { useChats } from '../context/ChatsContext';

import { Dialog } from '../components/AppDialog';
import { Toast } from '../components/Toast';
import { isChatHidden, isChatLocked, unhideChat, usePrivacyVersion } from '../services/v2/chatLock';
import ReadReceiptsRow from '../components/chatinfo/ReadReceiptsRow';
type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'GroupInfo'>;

const GroupInfoScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const styles = useMemo(() => stylesFunc(colorss), [colorss]);
  const { groupId, conversationId } = route.params;
  usePrivacyVersion();
  // New 2.0 routes are registered by the lead; untyped until then.
  const nav = navigation as any;
  const token = useAppSelector(selectAuthToken);
  const { conversations } = useChats();
  const profile = useAppSelector(selectHopenityProfile);
  const myUserId = normalizeChatUserId(profile?.userId) ?? '';

  const [groupInfo, setGroupInfo] = useState<GroupInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [openMember, setOpenMember] = useState<GroupMember | null>(null);
  const [muted, setMuted] = useState(() => isConversationMuted(String(conversationId)));

  // Tracks member IDs removed optimistically so re-fetches don't bring them back
  // if the server hasn't propagated the deletion yet.
  const pendingRemovedRef = useRef<Set<string>>(new Set());

  const createdBy = groupInfo?.createdBy ? normalizeChatUserId(groupInfo.createdBy) ?? groupInfo.createdBy : undefined;
  const roleFor = (m: GroupMember): Role => roleOf(normalizeChatUserId(m.userId) ?? m.userId, createdBy, m.isAdmin);
  const me = groupInfo?.members.find(m => normalizeChatUserId(m.userId) === myUserId);
  const myRole: Role = me ? roleFor(me) : 'MEMBER';
  const isAdmin = myRole !== 'MEMBER';

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const info = await fetchGroupInfo(groupId, token);
    if (info && pendingRemovedRef.current.size > 0) {
      setGroupInfo({
        ...info,
        members: info.members.filter(m => !pendingRemovedRef.current.has(m.userId)),
      });
    } else {
      setGroupInfo(info);
    }
    setLoading(false);
  }, [groupId, token]);

  useEffect(() => {
    void load();
  }, [load]);

  // Re-fetch on focus. Also merges any members passed back from AddGroupMembersScreen
  // for instant optimistic display before the fetch completes.
  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      const incoming = route.params.newMembers;
      if (incoming?.length) {
        setGroupInfo(prev => {
          if (!prev) return prev;
          const existingIds = new Set(prev.members.map(m => m.userId));
          const fresh = incoming.filter(m => !existingIds.has(m.userId));
          return fresh.length > 0 ? { ...prev, members: [...prev.members, ...fresh] } : prev;
        });
        navigation.setParams({ newMembers: undefined });
      }
      void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, token]),
  );

  const handlePickPhoto = async () => {
    if (!isAdmin || !token) return;
    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    if (res.didCancel || reportPickerError('photos', res) || !res.assets?.[0]?.uri) return;
    const uri = res.assets[0].uri!;
    setSaving(true);
    const uploaded = await uploadGroupPhoto(uri, token);
    if (uploaded) {
      await updateGroupInfo(groupId, { photoUrl: uploaded }, token);
      void load();
    } else {
      Dialog.alert('Upload failed', 'Could not upload photo. Try again.');
    }
    setSaving(false);
  };

  const handleSaveName = async () => {
    const name = nameInput.trim();
    if (!name || !token) return;
    setSaving(true);
    const ok = await updateGroupInfo(groupId, { name }, token);
    if (ok) {
      setGroupInfo(prev => (prev ? { ...prev, name } : prev));
      setEditingName(false);
    } else {
      Dialog.alert('Error', 'Could not update group name.');
    }
    setSaving(false);
  };

  const onMemberChanged = (opts?: { removedUserId?: string }) => {
    const gone = opts?.removedUserId;
    if (gone) {
      // Optimistic: pendingRemovedRef keeps re-fetches from bringing the member back.
      const m = groupInfo?.members.find(x => x.userId === gone);
      pendingRemovedRef.current.add(gone);
      setGroupInfo(prev => (prev ? { ...prev, members: prev.members.filter(x => x.userId !== gone) } : prev));
      appendGroupSystemMessage(conversationId, `${m?.name ?? gone} was removed by ${profile?.displayName ?? 'Admin'}.`);
    }
    void load();
  };

  const handleMute = async () => {
    if (!token) return;
    const next = !muted;
    setMutedConversation(String(conversationId), next);
    setMuted(next);
    const ok = await patchConversationMute(String(conversationId), next, token);
    if (!ok) {
      setMutedConversation(String(conversationId), !next);
      setMuted(!next);
      Dialog.alert('Error', 'Could not update mute. Try again.');
    }
  };

  if (loading || !groupInfo) {
    return (
      <View style={styles.safe}>
        <NavHeader title="Group Info" onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          {loading ? (
            <ActivityIndicator color={colorss.primary} size="large" />
          ) : (
            <>
              <Text style={styles.errorText}>Could not load group info.</Text>
              <Button title="Retry" onPress={load} />
            </>
          )}
        </View>
      </View>
    );
  }

  const count = groupInfo.members.length;
  const call = (kind: 'audio' | 'video') => () =>
    void startCall({
      navigate: (s, params) => (navigation as any).navigate(s, params),
      kind, token, conversationId: String(conversationId), displayName: groupInfo.name, avatarUrl: groupInfo.photoUrl, isGroup: true,
    });
  const ic = colorss.primary;
  const quick: QuickAction[] = [
    ...(!isAdmin && groupCallsOff(groupId) ? [] : [
      { id: 'audio', label: 'Audio', icon: <Phone size={22} color={ic} />, onPress: call('audio') },
      { id: 'video', label: 'Video', icon: <Video size={22} color={ic} />, onPress: call('video') },
    ]),
    { id: 'mute', label: muted ? 'Unmute' : 'Mute', icon: muted ? <Bell size={22} color={ic} /> : <BellOff size={22} color={ic} />, onPress: handleMute },
    { id: 'search', label: 'Search', icon: <SearchIcon size={22} color={ic} />, onPress: () => nav.navigate('ChatSearch', { chatId: String(conversationId), chatName: groupInfo.name }) },
  ];

  return (
    <View style={styles.safe}>
      <NavHeader title="Group Info" onBack={() => navigation.goBack()} />

      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Pressable onPress={handlePickPhoto} disabled={!isAdmin || saving} accessibilityRole="button" accessibilityLabel={isAdmin ? 'Change group photo' : 'Group photo'}>
            <Avatar uri={groupInfo.photoUrl} name={groupInfo.name} size={108} />
            {isAdmin && (
              <View style={styles.cameraOverlay}>
                <Camera size={16} color="#fff" />
              </View>
            )}
          </Pressable>

          {editingName ? (
            <View style={styles.nameEditRow}>
              <TextInput
                style={styles.nameInput}
                value={nameInput}
                onChangeText={setNameInput}
                autoFocus
                maxLength={60}
                onSubmitEditing={handleSaveName}
              />
              <Button title="Save" size="sm" onPress={handleSaveName} loading={saving} disabled={saving} />
              <Button title="Cancel" size="sm" variant="plain" onPress={() => setEditingName(false)} />
            </View>
          ) : (
            <Pressable
              onPress={() => {
                if (!isAdmin) return;
                setNameInput(groupInfo.name);
                setEditingName(true);
              }}
              disabled={!isAdmin}
              accessibilityRole={isAdmin ? 'button' : 'header'}
              accessibilityLabel={isAdmin ? `${groupInfo.name}, edit group name` : groupInfo.name}
            >
              <Text style={styles.groupName}>{groupInfo.name}</Text>
              {isAdmin && <Text style={styles.tapToEdit}>Tap to edit</Text>}
            </Pressable>
          )}

          <Text style={styles.memberCount}>Group · {count} member{count !== 1 ? 's' : ''}</Text>
        </View>

        <QuickActions items={quick} />

        {isAdmin && (
          <>
            <SectionLabel>Invite</SectionLabel>
            <Group>
              <Row
                first
                icon={<Link size={18} color="#fff" />}
                iconBg="#7C5CFF"
                title="Invite Link"
                subtitle="Copy or share a link people can join with"
                onPress={() => nav.navigate('GroupInvite', { groupId, conversationId })}
              />
              <Row
                icon={<Settings2 size={18} color="#fff" />}
                iconBg="#14B8A6"
                title="Manage Group"
                subtitle="Permissions, requests, recent actions"
                onPress={() => nav.navigate('GroupManage', { groupId, conversationId })}
              />
            </Group>
          </>
        )}

        <SectionLabel>In This Group</SectionLabel>
        <Group>
          <Row first icon={<ImageIcon size={18} color="#fff" />} iconBg={colorss.success} title="Photos, Files and Links" onPress={() => navigation.navigate('MediaTab', { screen: 'Media' })} />
          <Row icon={<Pin size={18} color="#fff" />} iconBg="#0A84FF" title="Pinned Messages" onPress={() => nav.navigate('PinnedMessages', { chatId: String(conversationId), kind: 'GROUP', canUnpin: isAdmin })} />
          {isAdmin ? <Row icon={<Palette size={18} color="#fff" />} iconBg={colorss.primary} title="Theme and Wallpaper" subtitle="Everyone in the group sees it" onPress={() => nav.navigate('Theme', { conversationId: String(conversationId) })} /> : null}
        </Group>

        <SectionLabel>Privacy & Safety</SectionLabel>
        <Group>
          <Row first icon={<LockIcon size={18} color="#fff" />} iconBg="#1FB37A" title="Lock Chat" onPress={() => isChatLocked(`v2:${conversationId}`) ? nav.navigate('ChatLockSettings', { chatId: `v2:${conversationId}`, chatName: groupInfo?.name ?? '' }) : nav.navigate('ChatLockIntro', { chatId: `v2:${conversationId}`, chatName: groupInfo?.name ?? '' })} />
          <Row icon={<EyeOffIcon size={18} color="#fff" />} iconBg="#636366" title={isChatHidden(`v2:${conversationId}`) ? 'Unhide Chat' : 'Hide Chat'} onPress={() => {
            if (!isChatHidden(`v2:${conversationId}`)) return nav.navigate('HiddenChatsIntro', { chatId: `v2:${conversationId}`, chatName: groupInfo?.name });
            unhideChat(`v2:${conversationId}`);
            Toast.info(`${groupInfo?.name ?? 'This group'} is back in your list`);
          }} />
          <ReadReceiptsRow conversationId={String(conversationId)} v2 />
        </Group>

        <SectionLabel>{`Members · ${count}`}</SectionLabel>
        <Group>
          {isAdmin ? (
            <Row first icon={<UserPlus size={18} color="#fff" />} iconBg={colorss.primary} title="Add Members" onPress={() => navigation.navigate('AddGroupMembers', { groupId, conversationId, existingMemberIds: groupInfo.members.map(m => m.userId) })} />
          ) : null}
          {groupInfo.members.slice(0, 6).map((member, i) => {
            const isSelf = normalizeChatUserId(member.userId) === myUserId;
            const mutedL = muteLabel(getMutedUntil(member.userId));
            return (
              <Row
                key={member.userId}
                first={i === 0 && !isAdmin}
                title={`${member.name ?? member.userId}${isSelf ? ' (You)' : ''}`}
                subtitle={mutedL ?? undefined}
                chevron={false}
                onPress={() => setOpenMember(member)}
                icon={<Avatar uri={member.image} name={member.name ?? ''} size={32} />}
                right={<RoleBadge role={roleFor(member)} muted={!!mutedL} />}
              />
            );
          })}
          {count > 6 ? (
            <Row icon={<Users size={18} color="#fff" />} iconBg="#0A84FF" title={`See all ${count} members`} onPress={() => nav.navigate('GroupMembers', { groupId, conversationId })} />
          ) : null}
        </Group>

        <View style={{ height: 22 }} />
        <Group>
          <Row first icon={<LogOut size={18} color="#fff" />} iconBg={colorss.error} title="Leave Group" destructive chevron={false} onPress={() => nav.navigate('GroupLeave', { groupId, conversationId })} />
        </Group>
      </KeyboardAwareScrollView>
      <MemberSheets
        member={openMember}
        role={openMember ? roleFor(openMember) : 'MEMBER'}
        isSelf={!!openMember && normalizeChatUserId(openMember.userId) === myUserId}
        viewerRole={myRole}
        groupId={groupId}
        token={token}
        navigation={navigation}
        conversations={conversations}
        onClose={() => setOpenMember(null)}
        onChanged={onMemberChanged}
      />
    </View>
  );
};

export default GroupInfoScreen;

const stylesFunc = (colorss: AppColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colorss.background },
  scroll: { paddingBottom: 40 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { color: colorss.textSecondary, fontSize: 15, marginBottom: 16 },
  header: { alignItems: 'center', paddingTop: 8, paddingBottom: 6, paddingHorizontal: 24 },
  cameraOverlay: {
    position: 'absolute', right: 0, bottom: 0, width: 28, height: 28, borderRadius: 14,
    backgroundColor: colorss.primaryStrong, justifyContent: 'center', alignItems: 'center',
  },
  groupName: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: colorss.textPrimary, marginTop: 10, textAlign: 'center' },
  tapToEdit: { fontSize: 12, color: colorss.textTertiary, textAlign: 'center' },
  memberCount: { fontSize: 14, color: colorss.textSecondary, marginTop: 2 },
  nameEditRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  nameInput: {
    flex: 1, fontSize: 17, color: colorss.textPrimary, backgroundColor: colorss.cardBg,
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8,
  },
});

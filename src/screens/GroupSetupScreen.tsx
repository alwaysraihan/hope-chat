import { reportPickerError } from '../utils/permissions';
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Image } from 'react-native';
import { Toast } from '../components/Toast';
import { Choice } from '../components/group/Choice';
import { updateGroupPermissions, type Who } from '../services/v2/groupAdmin';
import { StepBar } from '../components/privacy/parts';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { NavHeader, Button, SectionLabel } from '../ui';
import { useColors } from '../hooks/useColors';
import { Camera } from 'lucide-react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { createGroup, uploadGroupPhoto, updateGroupInfo } from '../services/groupService';
import { useChats } from '../context/ChatsContext';
import type { ConversationSummary } from '../context/ChatsContext';

import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'GroupSetup'>;

const ADD: { id: Who; title: string }[] = [{ id: 'ALL', title: 'Everyone in the group' }, { id: 'ADMINS', title: 'Only admins' }];

const GroupSetupScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const { selectedUserIds, selectedNames } = route.params;
  const token = useAppSelector(selectAuthToken);
  const { setConversations, reloadConversations } = useChats();

  const [groupName, setGroupName] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [whoCanAdd, setWhoCanAdd] = useState<Who>('ADMINS'); // the server's own default

  const handlePickPhoto = async () => {
    const res = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 1,
    });
    if (res.didCancel || reportPickerError('photos', res) || !res.assets?.[0]?.uri) return;
    setPhotoUri(res.assets[0].uri ?? null);
  };

  const handleCreate = async () => {
    const name = groupName.trim();
    if (!name) {
      Dialog.alert('Group name required', 'Please enter a name for the group.');
      return;
    }
    if (!token) return;
    setBusy(true);
    try {
      let resolvedPhotoUrl: string | undefined;
      if (photoUri) {
        const uploaded = await uploadGroupPhoto(photoUri, token);
        resolvedPhotoUrl = uploaded ?? undefined;
      }
      const result = await createGroup(
        name,
        selectedUserIds,
        token,
      );
      if (!result) {
        Dialog.alert('Error', 'Could not create the group. Please try again.');
        return;
      }

      // The group exists now, so a failure here is only worth a note: both can be changed later in Group info.
      const [photoSaved, addSaved] = await Promise.all([
        !photoUri ? true : resolvedPhotoUrl ? updateGroupInfo(result.groupId, { photoUrl: resolvedPhotoUrl }, token) : false,
        whoCanAdd === 'ADMINS' ? true : updateGroupPermissions(result.groupId, { whoCanAdd }).then(r => r.ok),
      ]);
      if (!photoSaved) resolvedPhotoUrl = undefined;
      if (!photoSaved || !addSaved) {
        Toast.error(!photoSaved ? 'Group created, but the photo was not saved. Add it in Group info.' : 'Group created, but “Everyone can add people” was not saved. Set it in Group permissions.');
      }

      const asked = result.invitedUserIds.length;
      if (asked && photoSaved && addSaved) {
        Toast.info(asked === 1 ? 'Group created. 1 person will join when they accept your invite.' : `Group created. ${asked} people will join when they accept your invite.`);
      }

      // Build a seed so InboxGate can render immediately without waiting
      // for the conversation to appear in the API reload.
      const seed: ConversationSummary = {
        id: result.conversationId,
        name,
        preview: '',
        time: '',
        unreadCount: 0,
        isGroup: true,
        groupName: name,
        groupPhotoUrl: resolvedPhotoUrl ?? null,
        avatarUrl: resolvedPhotoUrl ?? null,
        messages: [],
      };

      // Optimistically prepend so the chat list is correct when user presses back.
      setConversations(prev =>
        prev.some(c => c.id === seed.id) ? prev : [seed, ...prev],
      );

      // Sync the real list from the server in the background.
      reloadConversations().catch(() => {});

      navigation.reset({
        index: 1,
        routes: [
          { name: 'BottomTab' },
          {
            name: 'Inbox',
            params: {
              conversationId: result.conversationId,
              displayName: name,
              avatarUrl: resolvedPhotoUrl ?? null,
              seedConversation: seed,
            },
          },
        ],
      });
    } finally {
      setBusy(false);
    }
  };

  const preview = selectedNames.slice(0, 3).join(', ') +
    (selectedNames.length > 3 ? ` +${selectedNames.length - 3} more` : '');

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colorss.background }}>
      <NavHeader title="New Group" onBack={() => navigation.goBack()} />
      <StepBar step={2} total={2} label="Name the group" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ alignItems: 'center', paddingTop: 8, paddingBottom: 18 }}>
          <Pressable onPress={handlePickPhoto} accessibilityRole="button" accessibilityLabel="Add photo">
            <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colorss.cardBg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              {photoUri
                ? <Image source={{ uri: photoUri }} style={{ width: 96, height: 96 }} />
                : <Camera size={34} color={colorss.primary} />}
            </View>
          </Pressable>
          <Text onPress={handlePickPhoto} style={{ color: colorss.primary, fontWeight: '600', marginTop: 8, fontSize: 14.5 }}>
            {photoUri ? 'Change photo' : 'Add photo'}
          </Text>
        </View>

        <View style={{ marginHorizontal: 14, backgroundColor: colorss.cardBg, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1.5, borderColor: colorss.primary }}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: colorss.textSecondary }}>Group name</Text>
          <TextInput
            style={{ fontSize: 18, color: colorss.textPrimary, paddingVertical: 4, fontWeight: '500' }}
            placeholder="Picnic squad"
            placeholderTextColor={colorss.placeholder}
            value={groupName}
            onChangeText={setGroupName}
            maxLength={60}
            autoFocus
          />
        </View>

        <Text style={{ color: colorss.textSecondary, fontSize: 13, textAlign: 'center', marginTop: 14, paddingHorizontal: 24 }}>{preview}</Text>

        <SectionLabel>Who Can Add People</SectionLabel>
        <Choice options={ADD} value={whoCanAdd} onChange={setWhoCanAdd} />

        <Button
          title={`Create group · ${selectedUserIds.length + 1} people`}
          onPress={handleCreate}
          loading={busy}
          disabled={busy}
          style={{ marginHorizontal: 14, marginTop: 24 }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default GroupSetupScreen;

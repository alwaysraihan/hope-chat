import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Image } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { NavHeader, Button } from '../ui';
import { useColors } from '../hooks/useColors';
import { Camera } from 'lucide-react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { createGroup, uploadGroupPhoto } from '../services/groupService';
import { useChats } from '../context/ChatsContext';
import type { ConversationSummary } from '../context/ChatsContext';

import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'GroupSetup'>;

const GroupSetupScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const { selectedUserIds, selectedNames } = route.params;
  const token = useAppSelector(selectAuthToken);
  const { setConversations, reloadConversations } = useChats();

  const [groupName, setGroupName] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handlePickPhoto = async () => {
    const res = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 1,
    });
    if (res.didCancel || !res.assets?.[0]?.uri) return;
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
      <NavHeader title="New group" subtitle="Step 2 of 2" onBack={() => navigation.goBack()} />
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

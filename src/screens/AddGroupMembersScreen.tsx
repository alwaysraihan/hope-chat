import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppColors } from '../context/ThemeContext';
import { useColors } from '../hooks/useColors';
import FastImage from '@d11/react-native-fast-image';
import { Search } from 'lucide-react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';


import BackHeader from '../components/BackHeader';
import { IC_PROFILE } from '../assets';
import { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { addGroupMember } from '../services/groupService';
import { useFriendContacts } from '../hooks/useFriendContacts';
import { appendGroupSystemMessage } from '../services/offlineCache';
import { normalizeChatUserId } from '../utils/chatUserId';

import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<
  RootStackNavigatorParamList,
  'AddGroupMembers'
>;

const AddGroupMembersScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const styles = useMemo(() => stylesFunc(colorss), [colorss]);
  const { groupId, conversationId, existingMemberIds } = route.params;
  const { friends, loading, failed: loadFailed, reload } = useFriendContacts();
  const token = useAppSelector(selectAuthToken);
  const myProfile = useAppSelector(selectHopenityProfile);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const normalizedExisting = useMemo(
    () => new Set(existingMemberIds.map(id => normalizeChatUserId(id) || id)),
    [existingMemberIds],
  );

  // Friends who are not already in the group
  const contacts = useMemo(
    () => friends.filter(f => !normalizedExisting.has(normalizeChatUserId(f.userId) || f.userId)),
    [friends, normalizedExisting],
  );

  const filtered = useMemo(
    () =>
      contacts.filter(c =>
        c.name.toLowerCase().includes(search.toLowerCase()),
      ),
    [contacts, search],
  );

  const toggleSelect = (userId: string) => {
    setSelectedIds(prev =>
      prev.includes(userId)
        ? prev.filter(id => id !== userId)
        : [...prev, userId],
    );
  };

  const handleAdd = async () => {
    if (!token || selectedIds.length === 0) return;
    setBusy(true);
    const results = await Promise.all(
      selectedIds.map(userId => addGroupMember(groupId, userId, token)),
    );
    setBusy(false);
    const failed = results.filter(ok => !ok).length;
    const succeeded = selectedIds.length - failed;

    const addedIds = selectedIds.filter((_, i) => results[i]);
    if (succeeded > 0) {
      const addedNames = addedIds.map(uid => friends.find(f => f.userId === uid)?.name ?? uid);
      const label = addedNames.length <= 2
        ? addedNames.join(' and ')
        : `${addedNames.slice(0, 2).join(', ')} and ${addedNames.length - 2} more`;
      const adminName = myProfile?.displayName ?? 'Admin';
      appendGroupSystemMessage(
        conversationId,
        `${label} was added by ${adminName}.`,
      );
    }
    if (failed > 0) {
      Dialog.alert(
        'Partial failure',
        `${failed} member(s) could not be added. Try again.`,
      );
    }
    if (succeeded > 0) {
      // Pass the newly added members back so GroupInfoScreen can show them immediately
      // without waiting for the next API re-fetch.
      const newMembers = addedIds.map(uid => {
        const match = friends.find(f => f.userId === uid);
        return { userId: uid, name: match?.name, image: match?.avatarUrl ?? null };
      });
      navigation.navigate('GroupInfo', { groupId, conversationId, newMembers });
    } else {
      navigation.goBack();
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <BackHeader title="Add Members" navigation={navigation} />

      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.searchBar}>
          <Search size={20} color={colorss.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search"
            placeholderTextColor={colorss.placeholder}
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <View style={styles.hint}>
          <Text style={styles.hintText}>
            Only friends can be added here. Others can join with the invite link.
          </Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('GroupInvite', { groupId, conversationId })}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Text style={styles.hintLink}>Share invite link</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator color={colorss.accent} style={styles.loader} />
        ) : loadFailed ? (
          <Text style={styles.emptyText} onPress={reload}>
            Couldn't load your friends. Tap to try again.
          </Text>
        ) : contacts.length === 0 ? (
          <Text style={styles.emptyText}>
            {friends.length === 0 ? 'No friends yet.' : 'All your friends are already in this group.'}
          </Text>
        ) : filtered.length === 0 ? (
          <Text style={styles.emptyText}>No friends match your search.</Text>
        ) : (
          filtered.map(item => (
            <TouchableOpacity
              key={item.userId}
              style={styles.row}
              onPress={() => toggleSelect(item.userId)}
            >
              <FastImage
                source={
                  item.avatarUrl ? { uri: item.avatarUrl } : IC_PROFILE
                }
                style={styles.avatar}
                resizeMode={FastImage.resizeMode.cover}
              />
              <Text style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              <View
                style={[
                  styles.radio,
                  selectedIds.includes(item.userId)
                    ? styles.radioSelected
                    : null,
                ]}
              >
                {selectedIds.includes(item.userId) && (
                  <Text style={styles.radioCheck}>✓</Text>
                )}
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {selectedIds.length > 0 && (
        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.addBtn, busy && styles.addBtnBusy]}
            onPress={handleAdd}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator color={colorss.white} />
            ) : (
              <Text style={styles.addText}>
                Add {selectedIds.length} Member
                {selectedIds.length !== 1 ? 's' : ''}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
};

export default AddGroupMembersScreen;

const stylesFunc = (colorss: AppColors) => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colorss.background,
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colorss.white,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: colorss.border,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: colorss.textPrimary,
    fontSize: 15,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colorss.backgroundDeep,
  },
  name: {
    flex: 1,
    color: colorss.textPrimary,
    fontSize: 15,
    fontWeight: '500',
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colorss.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    backgroundColor: colorss.accent,
    borderColor: colorss.accent,
  },
  radioCheck: {
    color: colorss.white,
    fontSize: 13,
    fontWeight: '700',
  },
  hint: { marginBottom: 8, gap: 6 },
  hintText: { color: colorss.textSecondary, fontSize: 13, lineHeight: 19 },
  hintLink: { color: colorss.accent, fontSize: 14, fontWeight: '600' },
  loader: { marginTop: 40 },
  emptyText: {
    color: colorss.textSecondary,
    textAlign: 'center',
    marginTop: 40,
    fontSize: 14,
    lineHeight: 22,
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colorss.border,
    backgroundColor: colorss.white,
  },
  addBtn: {
    backgroundColor: colorss.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  addBtnBusy: {
    opacity: 0.6,
  },
  addText: {
    color: colorss.white,
    fontWeight: '700',
    fontSize: 16,
  },
});

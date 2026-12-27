import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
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
import { addGroupMember, type AddMemberResult } from '../services/groupService';
import { Toast } from '../components/Toast';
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
  const inGroup = useCallback((id: string) => normalizedExisting.has(normalizeChatUserId(id) || id), [normalizedExisting]);
  const { friends, shown, loading, failed: loadFailed, hasMore, loadMore, retry } = useFriendContacts({ search, exclude: inGroup });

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
    const count = (r: AddMemberResult) => results.filter(x => x === r).length;
    const failed = count('failed');
    const declined = count('declined');
    const invited = count('invited');
    const waiting = count('waiting');
    // Only people who are really in the group now.
    const addedIds = selectedIds.filter((_, i) => results[i] === 'added');
    const succeeded = addedIds.length;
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
    } else if (declined > 0) {
      Dialog.alert(
        declined === 1 ? 'Can’t invite this person again' : `Can’t invite ${declined} people again`,
        'They declined an invite to this group before. They can still join with the group link.',
      );
    }
    if (invited > 0) {
      Toast.info(invited === 1 ? 'Invite sent. They join when they accept.' : `${invited} invites sent. They join when they accept.`);
    } else if (waiting > 0) {
      Toast.info('Waiting for an admin to approve');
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

      <FlatList
        style={styles.container}
        keyboardShouldPersistTaps="handled"
        data={shown}
        extraData={selectedIds}
        keyExtractor={item => item.userId}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        ListHeaderComponent={
          <>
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
          </>
        }
        ListFooterComponent={
          loading ? (
            <ActivityIndicator color={colorss.accent} style={shown.length ? styles.loaderMore : styles.loader} />
          ) : loadFailed ? (
            <Text style={styles.emptyText} accessibilityRole="button" onPress={() => void retry()}>
              Couldn't load your friends. Tap to try again.
            </Text>
          ) : shown.length === 0 && !hasMore ? (
            <Text style={styles.emptyText}>
              {search.trim() ? 'No friends match your search.' : friends.length === 0 ? 'No friends yet.' : 'All your friends are already in this group.'}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
            <TouchableOpacity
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
        )}
      />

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
  loaderMore: { marginVertical: 16 },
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

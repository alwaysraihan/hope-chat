import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { UserX } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { IC_PROFILE } from '../assets';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import {
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import {
  fetchHopenityChatDirectory,
  unblockHopeChatUser,
} from '../services/chatService';
import { mapChatItemToSummary } from '../context/ChatsContext';
import { normalizeChatUserId } from '../utils/chatUserId';
import { useT } from '../hooks/useT';
import { useColors } from '../context/ThemeContext';
import { Avatar, EmptyState, ErrorState, Group, NavHeader, Row } from '../ui';
import { Footnote, RowAction } from '../components/settings/parts';

type Props = NativeStackScreenProps<
  RootStackNavigatorParamList,
  'BlockedPeople'
>;

const BlockedPeopleScreen: React.FC<Props> = ({ navigation }) => {
  const colors = useColors();
  const t = useT();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);

  const localUser = useMemo(
    () => ({
      _id:
        normalizeChatUserId(giftedChatUser?._id) ||
        normalizeChatUserId(profile?.userId) ||
        'me',
      name: giftedChatUser?.name ?? profile?.displayName ?? 'You',
    }),
    [giftedChatUser, profile],
  );

  const [blocked, setBlocked] = useState<
    ReturnType<typeof mapChatItemToSummary>[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
    try {
      const { chats } = await fetchHopenityChatDirectory(token, {
        status: 'blocked',
        limit: 100,
      });
      setBlocked(chats.map(c => mapChatItemToSummary(c, localUser)));
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [token, localUser]);

  useEffect(() => {
    void load();
  }, [load]);

  // No confirmation: unblocking is one tap because the person can block again.
  const handleUnblock = useCallback(
    async (item: ReturnType<typeof mapChatItemToSummary>) => {
      setUnblockingId(item.id);
      setFailed(false);
      try {
        await unblockHopeChatUser(item.id, token, !!item.isGroup || !item.isV1Chat);
        setBlocked(prev => prev.filter(b => b.id !== item.id));
      } catch {
        setFailed(true);
      } finally {
        setUnblockingId(null);
      }
    },
    [token],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <NavHeader title={t.blocked_people_title} onBack={() => navigation.goBack()} />
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.textSecondary} size="large" accessibilityLabel="Loading" />
        </View>
      ) : loadFailed && blocked.length === 0 ? (
        <ErrorState onRetry={() => void load()} />
      ) : blocked.length === 0 ? (
        <EmptyState
          icon={<UserX size={48} color={colors.textSecondary} />}
          title={t.blocked_empty_title}
          body={t.blocked_empty_body}
        />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={{ height: 14 }} />
          <Group>
            {blocked.map((item, i) => (
              <Row
                key={item.id}
                first={i === 0}
                icon={
                  <Avatar
                    source={item.avatarUrl ? { uri: item.avatarUrl } : IC_PROFILE}
                    name={item.name}
                    size={32}
                  />
                }
                title={item.name}
                right={
                  <RowAction
                    label={t.unblock}
                    accessibilityLabel={`${t.unblock} ${item.name}`}
                    busy={unblockingId === item.id}
                    onPress={() => handleUnblock(item)}
                  />
                }
              />
            ))}
          </Group>
          {failed ? <Footnote>Could not unblock. Please try again.</Footnote> : null}
          <Footnote>They aren’t told that you blocked them.</Footnote>
          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </View>
  );
};

export default BlockedPeopleScreen;

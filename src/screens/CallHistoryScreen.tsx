import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Press } from '../ui/motion';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackNavigatorParamList } from '../types/navigators';
import { useColors, useAppTheme } from '../context/ThemeContext';
import { Avatar, ChipRow, EmptyState, ErrorState, NavHeader, type } from '../ui';
import {
  fetchCallHistory,
  sortAndFilterCalls,
  formatCallWhen,
  type CallFilter,
  type CallRecord,
} from '../services/v2/callHistory';
import { CallIcon, callOutcomeLabel, callOutcomeOfRecord, callVisual } from '../components/call/callVisual';
import { useT } from '../hooks/useT';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { useChats } from '../context/ChatsContext';
import { openDirectChatWith } from '../utils/memberActions';

// Route "CallHistory" (no params) is registered by the navigation owner.
type Props = { navigation: NativeStackNavigationProp<RootStackNavigatorParamList> };

const CallHistoryScreen: React.FC<Props> = ({ navigation }) => {
  const colors = useColors();
  const { isDark } = useAppTheme();
  const t = useT();
  const token = useAppSelector(selectAuthToken);
  const { conversations } = useChats();
  const [calls, setCalls] = useState<CallRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<CallFilter>('all');

  const load = useCallback(() => {
    let alive = true;
    setFailed(false);
    fetchCallHistory()
      .then(r => alive && setCalls(r))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => load(), [load]);

  const rows = useMemo(() => sortAndFilterCalls(calls ?? [], filter), [calls, filter]);
  const missedColor = callVisual('missed', 'audio', isDark).color;

  // The chat header's call button rings the peer (permission check, invite,
  // room), so a call back opens that chat with the same button one tap away.
  const callBack = useCallback(
    (c: CallRecord) => {
      // Not in the list (deleted, or never written in): opened through the person, so the chat knows who it is with.
      if (c.peerUserId && !conversations.some(x => x.id === String(c.conversationId))) {
        void openDirectChatWith({ userId: c.peerUserId, name: c.name, avatarUrl: c.avatarUrl, navigation, token, conversations });
        return;
      }
      navigation.navigate('Inbox', { conversationId: c.conversationId, displayName: c.name, avatarUrl: c.avatarUrl ?? null });
    },
    [navigation, token, conversations],
  );

  const renderItem = ({ item: c }: { item: CallRecord }) => {
    const outcome = callOutcomeOfRecord(c);
    const summary = callOutcomeLabel(outcome, c.kind, t);
    const when = formatCallWhen(c.startedAt);
    return (
      <Press
        scale={0.985}
        tint={colors.surface2}
        unstable_pressDelay={50}
        onPress={() => callBack(c)}
        accessibilityRole="button"
        accessibilityLabel={`${c.name}, ${summary}, ${when}. ${t.calls_row_hint}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 68 }}
      >
        <Avatar uri={c.avatarUrl} name={c.name} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[type.rowTitle, { color: c.missed ? missedColor : colors.textPrimary }]}>
            {c.name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
            <View style={{ width: 21, height: 21, borderRadius: 10.5, alignItems: 'center', justifyContent: 'center', backgroundColor: `${callVisual(outcome, c.kind, isDark).color}20` }}>
              <CallIcon outcome={outcome} media={c.kind} size={13} strokeWidth={2.3} isDark={isDark} />
            </View>
            <Text style={[type.sub, { color: c.missed ? missedColor : colors.textSecondary }]}>{summary}</Text>
          </View>
        </View>
        <Text style={[type.caption, { color: colors.textSecondary }]}>{when}</Text>
      </Press>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.cardBg }}>
      <NavHeader title={t.calls_title} onBack={() => navigation.goBack()} background={colors.cardBg} />
      <ChipRow
        items={[
          { key: 'all', label: t.calls_all },
          { key: 'missed', label: t.call_missed },
        ]}
        active={filter}
        onChange={k => setFilter(k as CallFilter)}
      />
      {failed && calls === null ? (
        <ErrorState onRetry={() => { load(); }} />
      ) : calls === null ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={c => c.id}
          renderItem={renderItem}
          ListEmptyComponent={
            <EmptyState
              title={filter === 'missed' ? t.calls_none_missed : t.calls_none}
              body={filter === 'missed' ? undefined : t.calls_none_body}
            />
          }
        />
      )}
    </View>
  );
};

export default CallHistoryScreen;

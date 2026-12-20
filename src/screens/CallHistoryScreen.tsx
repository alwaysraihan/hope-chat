import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { Phone, Video } from 'lucide-react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackNavigatorParamList } from '../types/navigators';
import { useColors, useAppTheme } from '../context/ThemeContext';
import { Avatar, ChipRow, EmptyState, ErrorState, NavHeader, type } from '../ui';
import {
  fetchCallHistory,
  sortAndFilterCalls,
  callSummary,
  formatCallWhen,
  type CallFilter,
  type CallRecord,
} from '../services/v2/callHistory';

// Route "CallHistory" (no params) is registered by the navigation owner.
type Props = { navigation: NativeStackNavigationProp<RootStackNavigatorParamList> };

const MISSED_LIGHT = '#D3122B'; // 5.4:1 on white; colors.error is too light for text on white

const CallHistoryScreen: React.FC<Props> = ({ navigation }) => {
  const colors = useColors();
  const { isDark } = useAppTheme();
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
  const missedColor = isDark ? colors.error : MISSED_LIGHT;

  // The chat header's call button rings the peer (permission check, invite,
  // room), so a call back opens that chat with the same button one tap away.
  const callBack = useCallback(
    (c: CallRecord) =>
      navigation.navigate('Inbox', { conversationId: c.conversationId, displayName: c.name, avatarUrl: c.avatarUrl ?? null }),
    [navigation],
  );

  const renderItem = ({ item: c }: { item: CallRecord }) => {
    const KindIcon = c.kind === 'video' ? Video : Phone;
    const summary = callSummary(c);
    const when = formatCallWhen(c.startedAt);
    return (
      <Pressable
        onPress={() => callBack(c)}
        accessibilityRole="button"
        accessibilityLabel={`${c.name}, ${summary}, ${when}. Double tap to open the chat and call back.`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          minHeight: 68,
          backgroundColor: pressed ? colors.surface2 : 'transparent',
        })}
      >
        <Avatar uri={c.avatarUrl} name={c.name} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[type.rowTitle, { color: c.missed ? missedColor : colors.textPrimary }]}>
            {c.name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
            <KindIcon size={13} color={c.missed ? missedColor : colors.textSecondary} />
            <Text style={[type.sub, { color: c.missed ? missedColor : colors.textSecondary }]}>{summary}</Text>
          </View>
        </View>
        <Text style={[type.caption, { color: colors.textSecondary }]}>{when}</Text>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.cardBg }}>
      <NavHeader title="Calls" onBack={() => navigation.goBack()} background={colors.cardBg} />
      <ChipRow
        items={[
          { key: 'all', label: 'All' },
          { key: 'missed', label: 'Missed' },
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
              title={filter === 'missed' ? 'No missed calls' : 'No calls yet'}
              body={filter === 'missed' ? undefined : 'Calls you make and receive will show up here.'}
            />
          }
        />
      )}
    </View>
  );
};

export default CallHistoryScreen;

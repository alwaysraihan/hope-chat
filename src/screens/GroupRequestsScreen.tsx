import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Check, UserPlus } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { Avatar, Button, EmptyState, ErrorState, Group, NavHeader, SectionLabel, type } from '../ui';
import { Toast } from '../components/Toast';
import { decideJoinRequests, fetchJoinRequests, type JoinRequest } from '../services/v2/groupAdmin';

/** grprequests, grprequestsdone, grprequestsempty. Route: GroupRequests { groupId, conversationId? } */
const GroupRequestsScreen = ({ navigation, route }: any) => {
  const { groupId } = route.params;
  const c = useColors();
  const [list, setList] = useState<JoinRequest[] | null>(null);
  const [done, setDone] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => { setFailed(false); void fetchJoinRequests(groupId).then(r => (r ? setList(r) : setFailed(true))); }, [groupId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const decide = async (ids: string[], decision: 'approve' | 'decline') => {
    const names = (list ?? []).filter(r => ids.includes(r.id)).map(r => r.name.split(' ')[0]);
    const r = await decideJoinRequests(groupId, ids, decision);
    if (!r.ok) { Toast.error('Join requests are not available yet'); return; }
    setList(l => (l ?? []).filter(x => !ids.includes(x.id)));
    if (decision === 'approve' && ids.length > 1) setDone(names);
    else Toast.success(decision === 'approve' ? `${names[0]} can now read and send` : 'Request declined');
  };
  const back = () => navigation.goBack();

  if (done) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title="Join requests" onBack={back} />
        <EmptyState good icon={<Check size={38} color={c.success} />} title={`${done.length} people joined`} body={`${done.join(', ')} can now read and send.`} action={<Button title="Done" onPress={back} />} />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={`Join requests${list?.length ? ` · ${list.length}` : ''}`} onBack={back} />
      {!list && failed ? <ErrorState onRetry={load} /> : !list ? <ActivityIndicator style={{ marginTop: 40 }} color={c.primary} /> : list.length === 0 ? (
        <EmptyState icon={<UserPlus size={34} color={c.textSecondary} />} title="No requests right now" body="When people ask to join with your invite link, you will see them here."
          action={<Button title="Open invite link" variant="secondary" onPress={() => navigation.navigate('GroupInvite', route.params)} />} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <SectionLabel>Joined by invite link</SectionLabel>
          <Group>
            {list.map((r, i) => (
              <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hairline }}>
                <Avatar name={r.name} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>{r.name}</Text>
                  <Text style={[type.caption, { color: c.textSecondary }]} numberOfLines={1}>{r.note}</Text>
                </View>
                <Button title="Decline" size="sm" variant="secondary" onPress={() => decide([r.id], 'decline')} />
                <Button title="Approve" size="sm" variant="secondary" onPress={() => decide([r.id], 'approve')} />
              </View>
            ))}
          </Group>
          <Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 30, marginTop: 8 }]}>Declined people are not told. They can ask again unless you ban them.</Text>
          <View style={{ padding: 16, gap: 6 }}>
            <Button title={`Approve all ${list.length}`} onPress={() => decide(list.map(r => r.id), 'approve')} />
            <Button title="Decline all" variant="secondary" onPress={() => decide(list.map(r => r.id), 'decline')} />
          </View>
        </ScrollView>
      )}
    </View>
  );
};
export default GroupRequestsScreen;

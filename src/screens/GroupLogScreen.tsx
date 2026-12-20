import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Clock, Link, Lock, Pin, ShieldCheck, UserMinus, BellOff } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { Chip, EmptyState, ErrorState, Group, NavHeader, Row, SectionLabel, type } from '../ui';
import { fetchGroupActions, type GroupAction } from '../services/v2/groupAdmin';

const TILE = { userx: '#FF3B4E', mute: '#FF9F0A', pin: '#FF4E8C', shield: '#0A84FF', lock: '#1FB37A', link: '#14B8A6' } as const;
const FILTERS = ['All', 'Members', 'Settings', 'Messages'] as const;

/** grplog. Route: GroupLog { groupId, conversationId? } */
const GroupLogScreen = ({ navigation, route }: any) => {
  const c = useColors();
  const [items, setItems] = useState<GroupAction[] | null>(null);
  const [f, setF] = useState<(typeof FILTERS)[number]>('All');
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => { setFailed(false); void fetchGroupActions(route.params.groupId).then(r => (r ? setItems(r) : setFailed(true))); }, [route.params.groupId]);
  useEffect(() => { load(); }, [load]);
  const icons = { userx: UserMinus, mute: BellOff, pin: Pin, shield: ShieldCheck, lock: Lock, link: Link };
  const shown = (items ?? []).filter(a => f === 'All' || a.kind === f);
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Recent actions" onBack={() => navigation.goBack()} />
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        {FILTERS.map(x => <Chip key={x} label={x} active={f === x} onPress={() => setF(x)} />)}
      </View>
      {!items ? (failed ? <ErrorState onRetry={load} /> : <ActivityIndicator style={{ marginTop: 40 }} color={c.primary} />) : shown.length === 0 ? <EmptyState icon={<Clock size={34} color={c.textSecondary} />} title="No recent actions" body="What admins do in this group shows here for 30 days." /> : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          {(['Today', 'Yesterday'] as const).map(day => {
            const rows = shown.filter(a => a.day === day);
            if (!rows.length) return null;
            return (
              <View key={day}>
                <SectionLabel>{day}</SectionLabel>
                <Group>
                  {rows.map((a, i) => { const I = icons[a.icon]; return (
                    <Row key={a.id} first={i === 0} icon={<I size={18} color="#fff" />} iconBg={TILE[a.icon]} title={a.text} subtitle={`${a.by} · ${a.time}`} chevron={false} />
                  ); })}
                </Group>
              </View>
            );
          })}
          <Text style={[type.caption, { color: c.textSecondary, margin: 16, marginHorizontal: 30 }]}>Visible to admins only. Actions are kept for 30 days.</Text>
        </ScrollView>
      )}
    </View>
  );
};
export default GroupLogScreen;

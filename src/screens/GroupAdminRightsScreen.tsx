import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useColors } from '../hooks/useColors';
import { Check, Pin as PinI, Trash2, UserPlus, Pencil, Ban } from 'lucide-react-native';
import { Avatar, Button, Chip, Group, NavHeader, Row, SectionLabel, type } from '../ui';
import { RoleBadge } from '../components/group/RoleBadge';
import { Toast } from '../components/Toast';
import { useGroup } from '../components/group/useGroup';
import {
  ALL_OFF, detectPreset, getAdminRights, presetRights, RIGHT_COPY, RIGHT_KEYS, rightsSummary, setAdminRights,
  type RightKey, type Rights, type RightsPreset,
} from '../services/v2/groupAdmin';
import { normalizeChatUserId } from '../utils/chatUserId';

/**
 * grpadmins (no userId) and grpadminrights (userId).
 * Route: GroupAdminRights { groupId, conversationId?, userId?, name? }
 */
const RIGHT_ICON: Record<RightKey, React.ComponentType<{ size: number; color: string }>> = { editInfo: Pencil, addMembers: UserPlus, approveJoins: Check, pin: PinI, deleteOthers: Trash2, ban: Ban };

const GroupAdminRightsScreen = ({ navigation, route }: any) => {
  const { groupId, userId, name } = route.params;
  const c = useColors();
  const g = useGroup(groupId);
  const [rights, setRights] = useState<Rights>(ALL_OFF);
  const [saving, setSaving] = useState(false);
  const [rightsByAdmin, setRightsByAdmin] = useState<Record<string, Rights>>({});
  const admins = (g.info?.members ?? []).filter(m => g.roleFor(m) === 'ADMIN');
  const owner = (g.info?.members ?? []).find(m => g.roleFor(m) === 'OWNER');

  useEffect(() => { if (userId) void getAdminRights(groupId, userId).then(setRights); }, [groupId, userId]);
  useEffect(() => {
    if (userId || !admins.length) return;
    void Promise.all(admins.map(async a => [a.userId, await getAdminRights(groupId, a.userId)] as const)).then(e => setRightsByAdmin(Object.fromEntries(e)));
  }, [groupId, userId, g.info]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => navigation.goBack();
  if (g.loading || !g.info) return <View style={{ flex: 1, backgroundColor: c.background }}><NavHeader title="Admin Rights" onBack={back} /><ActivityIndicator style={{ marginTop: 40 }} color={c.primary} /></View>;

  if (!userId) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title="Admin Rights" onBack={back} />
        <ScrollView>
          <SectionLabel>Owner</SectionLabel>
          <Group><Row first icon={<Avatar uri={owner?.image} name={owner?.name ?? ''} size={32} />} title={owner?.name ?? 'Owner'} subtitle="Everything, always" chevron={false} right={<RoleBadge role="OWNER" />} /></Group>
          <SectionLabel>{`Admins · ${admins.length}`}</SectionLabel>
          <Group>
            {admins.map((a, i) => (
              <Row key={a.userId} first={i === 0} icon={<Avatar uri={a.image} name={a.name ?? ''} size={32} />} title={a.name ?? a.userId}
                subtitle={rightsByAdmin[a.userId] ? rightsSummary(rightsByAdmin[a.userId]) : undefined}
                onPress={g.isOwner ? () => navigation.navigate('GroupAdminRights', { groupId, userId: a.userId, name: a.name }) : undefined} />
            ))}
          </Group>
          <Text style={[type.caption, { color: c.textSecondary, margin: 16, marginHorizontal: 30 }]}>Admins cannot change the owner or other admins. To add an admin, open a member and choose Make admin.</Text>
        </ScrollView>
      </View>
    );
  }

  const preset = detectPreset(rights);
  const target = g.info.members.find(m => normalizeChatUserId(m.userId) === normalizeChatUserId(userId));
  const save = async () => {
    setSaving(true);
    const r = await setAdminRights(groupId, userId, rights);
    setSaving(false);
    if (r.ok) { Toast.success('Rights saved'); back(); } else Toast.error('Saving rights is not available yet');
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={`${name ?? target?.name ?? 'Admin'}’s rights`} onBack={back} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 14 }}>
          <Avatar uri={target?.image} name={target?.name ?? name ?? ''} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>{target?.name ?? name ?? 'Admin'}</Text>
            <Text style={[type.caption, { color: c.textSecondary }]} numberOfLines={1}>{`What they can do in ${g.info.name}`}</Text>
          </View>
          <RoleBadge role="ADMIN" />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
          {(['Helper', 'Moderator', 'Custom'] as RightsPreset[]).map(p => (
            <Chip key={p} label={p} active={preset === p} onPress={() => p !== 'Custom' && setRights(presetRights(p))} />
          ))}
        </View>
        <SectionLabel>They Can</SectionLabel>
        <Group>
          {RIGHT_KEYS.map((k: RightKey, i) => (
            <Row key={k} first={i === 0} icon={React.createElement(RIGHT_ICON[k], { size: 18, color: '#fff' })} iconBg={rights[k] ? '#0A84FF' : '#8E8E99'} title={RIGHT_COPY[k].title} subtitle={RIGHT_COPY[k].sub}
              toggle={{ value: rights[k], onChange: v => setRights(r => ({ ...r, [k]: v })), disabled: !g.isOwner }} />
          ))}
        </Group>
        <Text style={[type.caption, { color: c.textSecondary, margin: 16, marginHorizontal: 30 }]}>Only the owner can change these. Moderator turns on everything except Ban. Rights are saved once the server supports them.</Text>
        {g.isOwner ? <View style={{ paddingHorizontal: 16 }}><Button title="Save rights" onPress={save} loading={saving} /></View> : null}
      </ScrollView>
    </View>
  );
};
export default GroupAdminRightsScreen;

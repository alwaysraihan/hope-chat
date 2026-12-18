import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { LogOut } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { Avatar, Button, EmptyState, Group, NavHeader, Row, SectionLabel, type } from '../ui';
import { RadioMark } from '../components/group/Choice';
import { Dialog } from '../components/AppDialog';
import { Toast } from '../components/Toast';
import { useGroup } from '../components/group/useGroup';
import { leaveGroup, setGroupMemberAdmin } from '../services/groupService';
import { appendGroupSystemMessage } from '../services/offlineCache';

/**
 * grpleave, grpleaveowner, grpleaveconfirm, grpleft. Route: GroupLeave { groupId, conversationId }
 * Owner = group creator. The server has no transfer yet (DELETE members/me?newOwnerId= is planned),
 * so the chosen successor is made an admin first and the owner leaves; the screen says what is real.
 */
const GroupLeaveScreen = ({ navigation, route }: any) => {
  const { groupId, conversationId } = route.params;
  const c = useColors();
  const g = useGroup(groupId);
  const [pick, setPick] = useState<string | null>(null);
  const [left, setLeft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const back = () => navigation.goBack();
  const home = () => navigation.reset({ index: 0, routes: [{ name: 'BottomTab' }] });

  if (g.loading || !g.info) return <View style={{ flex: 1, backgroundColor: c.background }}><NavHeader onBack={back} /><ActivityIndicator style={{ marginTop: 40 }} color={c.primary} /></View>;
  const name = g.info.name;
  const admins = g.info.members.filter(m => g.roleFor(m) === 'ADMIN');
  const successor = admins.find(a => a.userId === pick) ?? admins[0];

  const doLeave = async () => {
    if (!g.token) return;
    setBusy(true);
    if (g.isOwner && successor) await setGroupMemberAdmin(groupId, successor.userId, true, g.token);
    const ok = await leaveGroup(groupId, g.token);
    setBusy(false);
    if (!ok) { Toast.error('Could not leave the group'); return; }
    appendGroupSystemMessage(conversationId, 'You left the group.');
    setLeft(g.isOwner && successor ? successor.name ?? 'Another admin' : '');
  };
  const confirm = () => Dialog.alert(
    g.isOwner && successor ? `Make ${successor.name} the owner and leave?` : `Leave ${name}?`,
    g.isOwner && successor ? `${successor.name} becomes an admin and takes over the group. You leave and need an invite to return.` : 'Your past messages stay in the group. To come back you will need a new invite or approval. Others see that you left.',
    [{ text: g.isOwner ? 'Transfer and leave' : 'Leave group', style: 'destructive', onPress: doLeave }, { text: 'Cancel', style: 'cancel' }],
  );

  if (left !== null) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader />
        <EmptyState icon={<LogOut size={34} color={c.textPrimary} />} title={`You left ${name}`} body={left ? `${left} now runs the group.` : undefined} action={<Button title="Back to chats" onPress={home} />} />
      </View>
    );
  }
  if (g.isOwner && admins.length) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title="Choose a new owner" onBack={back} />
        <ScrollView>
          <Text style={[type.sub, { color: c.textSecondary, marginHorizontal: 30, marginBottom: 6 }]}>You are the owner. Before you leave, hand the group to someone you trust. They get full control, including admin rights and the invite link.</Text>
          <SectionLabel>Admins</SectionLabel>
          <Group>
            {admins.map((a, i) => (
              <Row key={a.userId} first={i === 0} icon={<Avatar uri={a.image} name={a.name ?? ''} size={32} />} title={a.name ?? a.userId} chevron={false}
                subtitle={i === 0 ? 'Admin · suggested' : 'Admin'} onPress={() => setPick(a.userId)}
                right={<RadioMark on={successor?.userId === a.userId} />} />
            ))}
          </Group>
          <Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 30, marginTop: 8 }]}>If you have no admin, the longest-serving member becomes owner.</Text>
          <View style={{ padding: 16 }}><Button title="Transfer ownership and leave" onPress={confirm} loading={busy} /></View>
        </ScrollView>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Leave group" onBack={back} />
      <EmptyState icon={<LogOut size={34} color={c.textPrimary} />} title={g.isOwner ? 'You are the only admin' : `Leave ${name}?`}
        body={g.isOwner ? 'Make another member an admin first, then you can hand the group over. If you leave now, the server picks the longest-serving member.' : 'Your past messages stay in the group. To come back you will need a new invite or approval.'}
        action={<Button title="Leave group" variant="danger" onPress={confirm} loading={busy} />} />
    </View>
  );
};
export default GroupLeaveScreen;

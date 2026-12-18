import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Clock, Link, LogOut, Lock, Pin, ShieldCheck, UserPlus, Users } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { Avatar, Group, NavHeader, Row, type } from '../ui';
import { useGroup } from '../components/group/useGroup';
import { getJoinRequests, ROLE_LABEL } from '../services/v2/groupAdmin';
import { getPins } from '../services/v2/pinnedMessages';

/** grpmanage: one hub; members only see the rows their role allows. Route: GroupManage { groupId, conversationId } */
const GroupManageScreen = ({ navigation, route }: any) => {
  const { groupId, conversationId } = route.params;
  const c = useColors();
  const g = useGroup(groupId);
  const [pending, setPending] = useState(0);
  const [pinCount, setPinCount] = useState(0);
  useFocusEffect(useCallback(() => { void getJoinRequests(groupId).then(r => setPending(r.length)); void getPins(conversationId).then(p => setPinCount(p.length)); }, [groupId, conversationId]));
  const go = (name: string, extra?: object) => navigation.navigate(name, { groupId, conversationId, ...extra });

  if (g.loading || !g.info) {
    return <View style={{ flex: 1, backgroundColor: c.background }}><NavHeader title="Manage group" onBack={() => navigation.goBack()} /><ActivityIndicator style={{ marginTop: 40 }} color={c.primary} /></View>;
  }
  const admins = g.info.members.filter(m => g.roleFor(m) === 'ADMIN').length;
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Manage group" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ alignItems: 'center', paddingBottom: 12 }}>
          <Avatar uri={g.info.photoUrl} name={g.info.name} size={72} />
          <Text style={[type.title, { color: c.textPrimary, marginTop: 8 }]}>{g.info.name}</Text>
          <Text style={[type.sub, { color: c.textSecondary }]}>{g.isOwner ? 'You are the owner' : g.isAdmin ? 'You are an admin' : `You are a ${ROLE_LABEL[g.myRole].toLowerCase()}`}</Text>
        </View>
        {g.isAdmin ? (
          <Group>
            <Row first icon={<UserPlus size={18} color="#fff" />} iconBg="#FF9F0A" title="Join requests" subtitle={pending ? `${pending} waiting for a decision` : 'None waiting'} value={pending ? String(pending) : undefined} onPress={() => go('GroupRequests')} />
          </Group>
        ) : null}
        <View style={{ height: g.isAdmin ? 22 : 0 }} />
        <Group>
          <Row first icon={<Users size={18} color="#fff" />} iconBg="#0A84FF" title="Members and roles" value={String(g.info.members.length)} onPress={() => go('GroupMembers')} />
          {g.isAdmin ? <Row icon={<ShieldCheck size={18} color="#fff" />} iconBg="#7C5CFF" title="Admin rights" value={`${admins} admin${admins === 1 ? '' : 's'}`} onPress={() => go('GroupAdminRights')} /> : null}
          {g.isAdmin ? <Row icon={<Lock size={18} color="#fff" />} iconBg="#1FB37A" title="Group permissions" onPress={() => go('GroupPermissions')} /> : null}
          {g.isAdmin ? <Row icon={<Link size={18} color="#fff" />} iconBg="#14B8A6" title="Invite link" onPress={() => go('GroupInvite')} /> : null}
        </Group>
        <View style={{ height: 22 }} />
        <Group>
          <Row first icon={<Pin size={18} color="#fff" />} iconBg="#FF4E8C" title="Pinned messages" value={pinCount ? String(pinCount) : undefined} onPress={() => go('PinnedMessages', { chatId: conversationId, kind: 'GROUP' })} />
          {g.isAdmin ? <Row icon={<Clock size={18} color="#fff" />} iconBg="#8E8E99" title="Recent actions" subtitle="Only admins can see this" onPress={() => go('GroupLog')} /> : null}
        </Group>
        <View style={{ height: 22 }} />
        <Group>
          <Row first icon={<LogOut size={18} color="#fff" />} iconBg={c.error} title="Leave group" destructive chevron={false} onPress={() => go('GroupLeave')} />
        </Group>
      </ScrollView>
    </View>
  );
};
export default GroupManageScreen;

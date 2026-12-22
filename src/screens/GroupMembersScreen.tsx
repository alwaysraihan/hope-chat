import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useColors } from '../hooks/useColors';
import { Avatar, ChipRow, Group, NavHeader, Row, SearchField, EmptyState, ErrorState, SectionLabel, type } from '../ui';
import { useGroup } from '../components/group/useGroup';
import { RoleBadge } from '../components/group/RoleBadge';
import { MemberSheets } from '../components/group/MemberSheets';
import { getMutedUntil, muteLabel } from '../services/v2/groupAdmin';
import { useChats } from '../context/ChatsContext';
import { normalizeChatUserId } from '../utils/chatUserId';
import type { GroupMember } from '../services/groupService';


/** grpmembers, grpmembersearch + member action sheets. Route: GroupMembers { groupId, conversationId } */
const GroupMembersScreen = ({ navigation, route }: any) => {
  const { groupId } = route.params;
  const c = useColors();
  const g = useGroup(groupId);
  const { conversations } = useChats();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState(0);
  const [open, setOpen] = useState<GroupMember | null>(null);

  const rows = useMemo(() => {
    const all = g.info?.members ?? [];
    const rank = { OWNER: 0, ADMIN: 1, MEMBER: 2 } as const;
    return all
      .filter(m => (m.name ?? m.userId).toLowerCase().includes(q.trim().toLowerCase()))
      .filter(m => filter === 0 || (filter === 1 && g.roleFor(m) !== 'MEMBER') || (filter === 2 && muteLabel(getMutedUntil(m.userId))))
      .sort((a, b) => rank[g.roleFor(a)] - rank[g.roleFor(b)]);
  }, [g, q, filter]);

  const all = g.info?.members ?? [];
  const total = all.length;
  const nAdmins = all.filter(m => g.roleFor(m) !== 'MEMBER').length;
  const nMuted = all.filter(m => muteLabel(getMutedUntil(m.userId))).length;
  const FILTERS = [`All ${total}`, `Admins ${nAdmins}`, `Muted ${nMuted}`];
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Members" onBack={() => navigation.goBack()}
        right={g.isAdmin ? <Pressable accessibilityRole="button" accessibilityLabel="Add members" onPress={() => navigation.navigate('AddGroupMembers', { groupId, conversationId: route.params.conversationId, existingMemberIds: all.map(m => m.userId) })} style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 10, justifyContent: 'center' }}><Text style={{ color: c.primaryStrong, fontSize: 16, fontWeight: '600' }}>Add</Text></Pressable> : undefined} />
      <SearchField style={{ backgroundColor: c.cardBg }} value={q} onChangeText={setQ} placeholder={total ? `Search ${total} members` : 'Search members'} />
      <ChipRow items={FILTERS.map(f => ({ key: f, label: f }))} active={FILTERS[filter]} onChange={k => setFilter(FILTERS.indexOf(k))} />
      {g.loading ? <ActivityIndicator style={{ marginTop: 30 }} color={c.primary} /> : !g.info ? <ErrorState onRetry={() => void g.reload()} /> : (
        <FlatList
          data={rows}
          keyExtractor={m => m.userId}
          ListHeaderComponent={<SectionLabel>{q.trim() ? `${rows.length} result${rows.length === 1 ? '' : 's'}` : `${total} members`}</SectionLabel>}
          ListFooterComponent={<Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 30, marginTop: 8, marginBottom: 30 }]}>Tap a member to promote, mute or remove them. The owner is changed only when the owner leaves or hands over.</Text>}
          ListEmptyComponent={<EmptyState title="No one found" body="Try a different name." />}
          renderItem={({ item, index }) => {
            const self = normalizeChatUserId(item.userId) === g.myId;
            const role = g.roleFor(item);
            const mutedL = muteLabel(getMutedUntil(item.userId));
            return (
              <Group style={{ marginTop: 0, borderRadius: 0, ...(index === 0 ? { borderTopLeftRadius: 18, borderTopRightRadius: 18 } : null), ...(index === rows.length - 1 ? { borderBottomLeftRadius: 18, borderBottomRightRadius: 18 } : null) }}>
                <Row first={index === 0} icon={<Avatar uri={item.image} name={item.name ?? ''} size={32} />} title={`${item.name ?? item.userId}${self ? ' (You)' : ''}`}
                  subtitle={mutedL ?? undefined} chevron onPress={() => setOpen(item)}
                  right={<RoleBadge role={role} muted={!!mutedL} />} />
              </Group>
            );
          }}
        />
      )}
      <MemberSheets
        member={open}
        role={open ? g.roleFor(open) : 'MEMBER'}
        isSelf={!!open && normalizeChatUserId(open.userId) === g.myId}
        viewerRole={g.myRole}
        groupId={groupId}
        token={g.token}
        navigation={navigation}
        conversations={conversations}
        onClose={() => setOpen(null)}
        onChanged={() => void g.reload()}
      />
    </View>
  );
};
export default GroupMembersScreen;

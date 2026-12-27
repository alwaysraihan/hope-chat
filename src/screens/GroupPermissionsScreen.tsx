import React, { useEffect, useState } from 'react';
import { SheetScrollView } from '../ui/SheetModal';
import { ScrollView, Text, View } from 'react-native';
import { useColors } from '../hooks/useColors';
import { Group, NavHeader, Row, SectionLabel, type } from '../ui';
import { Toast } from '../components/Toast';
import { Choice } from '../components/group/Choice';
import { GroupSheet, SheetButtons, SheetTitle } from '../components/group/GroupSheet';
import { getGroupPermissions, groupWriteFailureText, SLOW_OPTIONS, slowLabel, updateGroupPermissions, type Permissions, type Who } from '../services/v2/groupAdmin';

const WHO: { id: Who; title: string; sub?: string }[] = [{ id: 'ALL', title: 'Everyone' }, { id: 'ADMINS', title: 'Only admins' }];
const SEND: { id: Who; title: string; sub?: string }[] = [
  { id: 'ALL', title: 'Everyone', sub: 'All members can write' },
  { id: 'ADMINS', title: 'Only admins', sub: 'Announcement mode: members can read and react' },
];

const CALL: { id: Who; title: string; sub?: string }[] = [
  { id: 'ALL', title: 'Everyone' },
  { id: 'ADMINS', title: 'Only admins', sub: 'Members can still join a call an admin starts' },
];

/** grpperms + grpslow. Route: GroupPermissions { groupId, conversationId? } */
const GroupPermissionsScreen = ({ navigation, route }: any) => {
  const { groupId } = route.params;
  const c = useColors();
  const [p, setP] = useState<Permissions | null>(null);
  const [slowOpen, setSlowOpen] = useState(false);
  const [slow, setSlow] = useState(0);
  useEffect(() => { void getGroupPermissions(groupId).then(v => { setP(v); setSlow(v.slowModeSeconds); }); }, [groupId]);

  // Applies at once; reverts and says so when the server cannot save it yet.
  const change = async (patch: Partial<Permissions>) => {
    if (!p) return;
    const prev = p;
    setP({ ...p, ...patch });
    const r = await updateGroupPermissions(groupId, patch);
    if (!r.ok) { setP(prev); Toast.error(groupWriteFailureText(r, 'Changing permissions')); }
  };
  const body = (t: string) => <Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 30, marginTop: 6 }]}>{t}</Text>;
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Group Permissions" onBack={() => navigation.goBack()} />
      {p ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <SectionLabel>Who Can Send Messages</SectionLabel>
          <Choice options={SEND} value={p.whoCanSend} onChange={v => change({ whoCanSend: v })} />
          {p.whoCanCall ? (
            <>
              <SectionLabel>Who Can Start Calls</SectionLabel>
              <Choice options={CALL} value={p.whoCanCall} onChange={v => change({ whoCanCall: v })} />
            </>
          ) : null}
          <SectionLabel>Who Can Edit Group Info</SectionLabel>
          <Choice options={WHO} value={p.whoCanEditInfo} onChange={v => change({ whoCanEditInfo: v })} />
          <SectionLabel>Who Can Add Members</SectionLabel>
          <Choice options={WHO} value={p.whoCanAdd} onChange={v => change({ whoCanAdd: v })} />
          <SectionLabel>Who Can Pin Messages</SectionLabel>
          <Choice options={WHO} value={p.whoCanPin} onChange={v => change({ whoCanPin: v })} />
          <SectionLabel>Slow Mode</SectionLabel>
          <Group><Row first title="Slow Mode" subtitle="Members can send one message every…" value={slowLabel(p.slowModeSeconds)} onPress={() => { setSlow(p.slowModeSeconds); setSlowOpen(true); }} /></Group>
          <SectionLabel>New Members</SectionLabel>
          <Group><Row first title="Approve New Members" subtitle="Admins review everyone who joins by link" toggle={{ value: p.approveNewMembers, onChange: v => change({ approveNewMembers: v }) }} /></Group>
          {body('Changes apply at once and the group sees a short note.')}
        </ScrollView>
      ) : null}
      <GroupSheet visible={slowOpen} onClose={() => setSlowOpen(false)}>
        <SheetTitle title="Slow mode" body={slow ? `Members can send one message every ${slowLabel(slow).toLowerCase()}. Admins and the owner are not slowed.` : 'Members can send as often as they like.'} />
        <SheetScrollView style={{ maxHeight: 340 }}>
          <Choice options={SLOW_OPTIONS.map(s => ({ id: s, title: slowLabel(s) }))} value={slow} onChange={setSlow} />
        </SheetScrollView>
        <SheetButtons primary={{ title: 'Save', onPress: () => { setSlowOpen(false); void change({ slowModeSeconds: slow }); } }} secondary={{ title: 'Cancel', onPress: () => setSlowOpen(false) }} />
      </GroupSheet>
    </View>
  );
};
export default GroupPermissionsScreen;

import React, { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Bell, BellOff, ShieldCheck, ShieldOff, User, UserMinus } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Avatar, Button, Group, Row, type } from '../../ui';
import { useT } from '../../hooks/useT';
import { openHopenityProfile } from '../../services/hopenityLinking';
import { useMemberProfile } from './useMemberProfile';
import { Dialog } from '../AppDialog';
import { Toast } from '../Toast';
import { GroupSheet, SheetButtons, SheetTitle } from './GroupSheet';
import { RoleBadge } from './RoleBadge';
import { RadioMark } from './Choice';
import { removeGroupMember, setGroupMemberAdmin, type GroupMember } from '../../services/groupService';
import { adminFeaturesLive, getMutedUntil, MUTE_OPTIONS, muteLabel, muteMember, rightsSummary, getAdminRights, ROLE_LABEL, type MuteDuration, type Role } from '../../services/v2/groupAdmin';
import { openDirectChatWith } from '../../utils/memberActions';

type Step = 'actions' | 'mute' | 'remove';
type Props = {
  member: GroupMember | null;
  /** Omitted where the role is not known (group thread). */
  role?: Role;
  /** The tapped person is the viewer: only "View profile". */
  isSelf?: boolean;
  /** Viewer's own role. */
  viewerRole: Role;
  groupId: string;
  token: string | null;
  navigation: any;
  conversations: any[];
  onClose: () => void;
  /** Called after a change that the list must reflect (re-fetch). */
  onChanged: (opts?: { removedUserId?: string }) => void;
};

/** Mini profile (message / view profile) plus grpmemberact / grpmemberadmin / grpmute / grpremoveconfirm as one sheet with steps. */
export function MemberSheets({ member, isSelf, role, viewerRole, groupId, token, navigation, conversations, onClose, onChanged }: Props) {
  const c = useColors();
  const [step, setStep] = useState<Step>('actions');
  const [mute, setMute] = useState<MuteDuration>('1d');
  const [busy, setBusy] = useState(false);
  const [rightsText, setRightsText] = useState('');
  const t = useT();
  const { username: foundUsername, blocked } = useMemberProfile(isSelf ? undefined : member?.userId, member?.name, token);
  useEffect(() => { setStep('actions'); setMute('1d'); }, [member?.userId]);
  useEffect(() => {
    if (member && role === 'ADMIN') void getAdminRights(groupId, member.userId).then(r => setRightsText(rightsSummary(r)));
  }, [member, role, groupId]);
  if (!member) return <GroupSheet visible={false} onClose={onClose}>{null}</GroupSheet>;

  const name = member.name ?? member.userId;
  const mutedLabel = muteLabel(getMutedUntil(member.userId));
  const isOwnerViewer = viewerRole === 'OWNER';
  // Admins cannot act on other admins; nobody acts on the owner.
  const canAct = !isSelf && !!role && role !== 'OWNER' && (isOwnerViewer || (viewerRole === 'ADMIN' && role === 'MEMBER'));
  const username = member.username ?? foundUsername;
  const showDemote = !isSelf && isOwnerViewer && role === 'ADMIN';
  const hasAdminRows = canAct || showDemote;
  const live = adminFeaturesLive();

  const done = (msg: string, removed?: string) => { Toast.success(msg); onChanged({ removedUserId: removed }); onClose(); };

  const choosesRights = isOwnerViewer && live;
  const promote = () => Dialog.alert(`Make ${name} an admin?`, choosesRights ? 'Admins can help run the group. You choose exactly what they can do on the next screen, and you can change it any time.' : 'Admins can help run the group.', [
    { text: choosesRights ? 'Make admin and choose rights' : 'Make admin', onPress: async () => {
      if (!token) return;
      const ok = await setGroupMemberAdmin(groupId, member.userId, true, token);
      if (!ok) { Toast.error('Could not update role'); return; }
      onChanged();
      onClose();
      if (isOwnerViewer && live) navigation.navigate('GroupAdminRights', { groupId, userId: member.userId, name });
      else Toast.success(`${name} is now an admin`);
    } },
    { text: 'Cancel', style: 'cancel' },
  ]);
  const demote = () => Dialog.alert(`Remove ${name} as admin?`, `${name} stays in the group as a member and loses admin rights.`, [
    { text: 'Remove as admin', style: 'destructive', onPress: async () => {
      if (!token) return;
      const ok = await setGroupMemberAdmin(groupId, member.userId, false, token);
      ok ? done(`${name} is now a member`) : Toast.error('Could not update role');
    } },
    { text: 'Cancel', style: 'cancel' },
  ]);
  const muteText = (lead: string) => { const l = MUTE_OPTIONS.find(o => o.id === mute)?.label ?? ''; return /^until/i.test(l) ? `${lead} ${l.replace(/^U/, 'u')}` : `${lead} for ${l.toLowerCase()}`; };
  const doMute = async () => {
    setBusy(true);
    const r = await muteMember(groupId, member.userId, mute);
    setBusy(false);
    r.ok ? done(muteText(`${name} muted`)) : Toast.error('Muting is not available yet');
  };
  const unmute = async () => {
    const r = await muteMember(groupId, member.userId, null);
    r.ok ? done(`${name} can send again`) : Toast.error('Not available yet');
  };
  const doRemove = async () => {
    if (!token) return;
    setBusy(true);
    const ok = await removeGroupMember(groupId, member.userId, token);
    setBusy(false);
    ok ? done(`${name} removed`, member.userId) : Toast.error('Could not remove member');
  };

  const roleLine = mutedLabel ?? (role ? ROLE_LABEL[role] : null);

  return (
    <GroupSheet visible onClose={onClose}>
      {step === 'actions' && (
        <>
          <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingTop: 6, paddingBottom: 14 }}>
            <Avatar uri={member.image} name={name} size={84} />
            <Text style={[type.headline, { color: c.textPrimary, marginTop: 10, textAlign: 'center' }]} numberOfLines={1} accessibilityRole="header">{name}</Text>
            {username ? <Text style={[type.sub, { color: c.textSecondary }]} numberOfLines={1}>@{username}</Text> : null}
            {role && role !== 'MEMBER' ? <View style={{ marginTop: 6 }}><RoleBadge role={role} muted={!!mutedLabel} /></View> : null}
            {mutedLabel ? <Text style={[type.caption, { color: c.textSecondary, marginTop: 4 }]}>{roleLine}</Text> : null}
          </View>
          {!isSelf && blocked !== true ? (
            <Button title={t.member_message} loading={blocked === undefined && !!token} style={{ marginHorizontal: 16, marginBottom: 10 }}
              onPress={() => {
                onClose();
                openDirectChatWith({ userId: member.userId, name, avatarUrl: member.image ?? null, navigation, token, conversations })
                  .catch(() => Toast.error("Couldn't open the chat. Please try again."));
              }} />
          ) : null}
          <Group>
            <Row first icon={<User size={18} color="#fff" />} iconBg="#8E8E99" title={t.member_view_profile}
              onPress={() => { onClose(); openHopenityProfile(member.userId).catch(() => {}); }} />
          </Group>
          {hasAdminRows ? (
            <Group style={{ marginTop: 10 }}>
              {canAct && role === 'MEMBER' ? <Row first icon={<ShieldCheck size={18} color="#fff" />} iconBg="#0A84FF" title="Make Admin" subtitle="Choose what they can do" onPress={promote} /> : null}
              {showDemote ? (
                <>
                  {live ? <Row first icon={<ShieldCheck size={18} color="#fff" />} iconBg="#0A84FF" title="Edit Admin Rights" subtitle={rightsText} onPress={() => { onClose(); navigation.navigate('GroupAdminRights', { groupId, userId: member.userId, name }); }} /> : null}
                  <Row first={!live} icon={<ShieldOff size={18} color="#fff" />} iconBg="#8E8E99" title="Remove as Admin" subtitle="Back to a regular member" onPress={demote} />
                </>
              ) : null}
              {canAct && live ? (
                mutedLabel
                  ? <Row first={role !== 'MEMBER' && !showDemote} icon={<Bell size={18} color="#fff" />} iconBg="#FF9F0A" title="Unmute in This Group" onPress={unmute} />
                  : <Row first={role !== 'MEMBER' && !showDemote} icon={<BellOff size={18} color="#fff" />} iconBg="#FF9F0A" title="Mute in This Group" subtitle="They can read but not send" onPress={() => setStep('mute')} />
              ) : null}
              {canAct ? <Row icon={<UserMinus size={18} color="#fff" />} iconBg={c.error} title="Remove from Group" destructive chevron={false} onPress={() => setStep('remove')} /> : null}
            </Group>
          ) : null}
          <SheetButtons secondary={{ title: 'Cancel', onPress: onClose }} />
        </>
      )}
      {step === 'mute' && (
        <>
          <SheetTitle title={`Mute ${name}`} body="They can still read, react and leave." />
          <Group>
            {MUTE_OPTIONS.map((o, i) => (
              <Row key={o.id} first={i === 0} title={o.label} chevron={false} onPress={() => setMute(o.id)}
                right={<RadioMark on={mute === o.id} />} />
            ))}
          </Group>
          <Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 30, marginTop: 8 }]}>{`${name} sees “An admin muted you${muteText("")}”. Admins can lift it at any time.`}</Text>
          <SheetButtons primary={{ title: muteText('Mute'), onPress: doMute, loading: busy }} secondary={{ title: 'Back', onPress: () => setStep('actions') }} />
        </>
      )}
      {step === 'remove' && (
        <>
          <SheetTitle title={`Remove ${name}?`} body={live ? 'They are told they were removed and can rejoin with a link unless you also ban them.' : 'They are told they were removed and can rejoin with a link.'} />
          {live ? <RemoveOptions /> : null}
          <SheetButtons danger primary={{ title: `Remove ${name}`, onPress: doRemove, loading: busy }} secondary={{ title: 'Cancel', onPress: () => setStep('actions') }} />
        </>
      )}
    </GroupSheet>
  );
}

/** Clean-up choices: shown disabled, no server support yet. */
function RemoveOptions() {
  const c = useColors();
  const [del, setDel] = useState(false);
  const [ban, setBan] = useState(false);
  return (
    <>
      <Group>
        <Row first title="Delete Their Messages from the Last 24 Hours" right={<Switch disabled value={del} onValueChange={setDel} trackColor={{ true: c.success, false: c.switchOff }} accessibilityLabel="Delete recent messages" />} />
        <Row title="Ban from Rejoining" subtitle="Blocks the invite link for them" right={<Switch disabled value={ban} onValueChange={setBan} trackColor={{ true: c.success, false: c.switchOff }} accessibilityLabel="Ban from rejoining" />} />
      </Group>
      <Pressable accessible={false}><Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 30, marginTop: 6 }]}>These two options are not available yet. Removing only removes the person.</Text></Pressable>
    </>
  );
}

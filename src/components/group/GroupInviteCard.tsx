import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import { Avatar } from '../../ui';
import { Dialog } from '../AppDialog';
import { Toast } from '../Toast';
import { answerGroupInvite, type GroupInvite } from '../../services/v2/groupInvites';

/** An invitation to a group: who asked, how big it is, and my answer. Same card as a message request. */
export const GroupInviteCard = React.memo(function GroupInviteCard({ invite, onJoined }: { invite: GroupInvite; onJoined: () => void }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const { groupId, groupName, memberCount, invitedByName } = invite;

  const send = async (answer: 'accept' | 'decline') => {
    setBusy(true);
    const r = await answerGroupInvite(groupId, answer);
    setBusy(false);
    if (!r.ok) return void Toast.error(r.message);
    if (answer === 'decline') return void Toast.info('Invite declined');
    if (r.waiting) return void Toast.info('An admin will let you in');
    Toast.success(`You joined ${groupName}`);
    onJoined();
  };
  const decline = () =>
    Dialog.alert('Decline this invite?', `${groupName} can’t invite you again. You can still join later with its group link.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Decline', style: 'destructive', onPress: () => void send('decline') },
    ]);
  const pill = (label: string, onPress: () => void, color: string, bg: string, spin = false) => (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={`${label} invite to ${groupName}`}
      accessibilityState={{ disabled: busy, busy: spin }}
      style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, opacity: pressed || (busy && !spin) ? 0.6 : 1 })}
    >
      {spin ? <ActivityIndicator size="small" color={color} /> : <Text style={{ color, fontSize: 14.5, fontWeight: '700' }}>{label}</Text>}
    </Pressable>
  );
  return (
    <View style={{ marginHorizontal: 14, marginBottom: 10, borderRadius: 20, backgroundColor: c.cardBg, padding: 14 }}>
      <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar uri={invite.groupPhotoUrl} name={groupName} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '700' }} numberOfLines={1}>{groupName}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 1 }} numberOfLines={2}>
            {`${invitedByName} invited you · ${memberCount} ${memberCount === 1 ? 'member' : 'members'}`}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {pill('Decline', decline, c.textPrimary, c.surface2)}
        {pill('Accept', () => void send('accept'), '#fff', c.primaryStrong, busy)}
      </View>
    </View>
  );
});

import React, { useEffect, useState } from 'react';
import { fetchGroupInfo, type GroupMember } from '../../services/groupService';
import { normalizeChatUserId } from '../../utils/chatUserId';
import { MemberSheets } from './MemberSheets';

type Props = {
  /** The tapped sender, or null when closed. */
  sender: { userId: string; name: string } | null;
  groupId: string;
  myUserId: string | number | undefined;
  token: string | null;
  navigation: any;
  conversations: any[];
  onClose: () => void;
};

/** Mini profile opened from a sender's avatar or name in a group thread (no admin actions). */
export function ThreadMemberSheet({ sender, groupId, myUserId, ...rest }: Props) {
  const [members, setMembers] = useState<GroupMember[]>([]);
  const { token } = rest;
  const open = !!sender;

  // The bubble only knows id and name; the group list adds the photo.
  useEffect(() => {
    if (!open || !token) return;
    let cancelled = false;
    void fetchGroupInfo(groupId, token).then(info => {
      if (info && !cancelled) setMembers(info.members);
    });
    return () => { cancelled = true; };
  }, [open, groupId, token]);

  const id = sender ? normalizeChatUserId(sender.userId) : '';
  const known = sender ? members.find(m => normalizeChatUserId(m.userId) === id) : undefined;
  const member = sender
    ? { ...known, userId: sender.userId, name: known?.name ?? sender.name }
    : null;

  return (
    <MemberSheets
      {...rest}
      member={member}
      isSelf={!!sender && id === normalizeChatUserId(myUserId)}
      viewerRole="MEMBER"
      groupId={groupId}
      onChanged={() => {}}
    />
  );
}

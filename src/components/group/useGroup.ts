import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAppSelector } from '../../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { fetchGroupInfo, type GroupInfo, type GroupMember } from '../../services/groupService';
import { normalizeChatUserId } from '../../utils/chatUserId';
import { roleOf, type Role } from '../../services/v2/groupAdmin';

export type GroupCtx = {
  token: string | null;
  info: GroupInfo | null;
  loading: boolean;
  myId: string;
  myRole: Role;
  isOwner: boolean;
  isAdmin: boolean;
  roleFor: (m: GroupMember) => Role;
  reload: () => Promise<void>;
  setInfo: React.Dispatch<React.SetStateAction<GroupInfo | null>>;
};

/** Loads the group on focus and derives roles (owner = creator, admin = isAdmin). */
export function useGroup(groupId: string): GroupCtx {
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const myId = normalizeChatUserId(profile?.userId) ?? '';
  const [info, setInfo] = useState<GroupInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!token || !groupId) return;
    const next = await fetchGroupInfo(groupId, token);
    // A failed refresh keeps what is already on screen; a failed first load leaves info null (screens show an error).
    setInfo(prev => next ?? prev);
    setLoading(false);
  }, [groupId, token]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));

  const createdBy = info?.createdBy ? normalizeChatUserId(info.createdBy) ?? info.createdBy : undefined;
  const roleFor = (m: GroupMember): Role => roleOf(normalizeChatUserId(m.userId) ?? m.userId, createdBy, m.isAdmin);
  const me = info?.members.find(m => normalizeChatUserId(m.userId) === myId);
  const myRole: Role = me ? roleFor(me) : 'MEMBER';
  return { token, info, loading, myId, myRole, isOwner: myRole === 'OWNER', isAdmin: myRole !== 'MEMBER', roleFor, reload, setInfo };
}

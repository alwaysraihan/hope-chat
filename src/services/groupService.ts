import { API_BASE_URL } from '../config/env';

function bearer(token: string): string {
  return `Bearer ${token.replace(/^Bearer\s+/i, '').trim()}`;
}

export type GroupMember = {
  userId: string;
  name?: string;
  username?: string;
  image?: string | null;
  isAdmin?: boolean;
  joinedAt?: string;
};

export type GroupInfo = {
  id: string;
  name: string;
  photoUrl?: string | null;
  members: GroupMember[];
  createdBy?: string;
  createdAt?: string;
};

export type CreateGroupResult = {
  groupId: string;
  conversationId: string;
  /** People who are asked first: invited, not in the group yet. */
  invitedUserIds: string[];
} | null;

/** Exported for tests. The server sends groupName, groupPhotoUrl and createdByUserId. */
export function normalizeGroupInfo(raw: Record<string, unknown>): GroupInfo {
  const rawMembers = (raw.members ?? raw.participants ?? []) as Record<string, unknown>[];
  const members: GroupMember[] = rawMembers.map(m => ({
    userId: String(m.userId ?? m.user_id ?? m.id ?? ''),
    name: (m.name ?? m.displayName) as string | undefined,
    username: typeof m.username === 'string' && m.username ? m.username : undefined,
    image: (m.image ?? m.photo ?? m.avatar ?? null) as string | null | undefined,
    isAdmin: (m.isAdmin ?? (m.role === 'admin')) as boolean | undefined,
    joinedAt: (m.joinedAt ?? m.joined_at) as string | undefined,
  }));
  return {
    id: String(raw.id),
    name: (raw.name ?? raw.groupName ?? '') as string,
    photoUrl: (raw.groupPhotoUrl ?? raw.photoUrl ?? raw.photo ?? raw.image ?? null) as string | null | undefined,
    members,
    createdBy: (raw.ownerUserId ?? raw.createdByUserId ?? raw.createdBy ?? raw.created_by) as string | undefined,
    createdAt: (raw.createdAt ?? raw.created_at) as string | undefined,
  };
}

export async function createGroup(
  name: string,
  memberUserIds: string[],
  token: string,
): Promise<CreateGroupResult> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v2/groups`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: bearer(token),
      },
      body: JSON.stringify({ name, memberUserIds }),
    });
    const json = await res.json().catch(() => null);
    const raw = json?.responseObject ?? json?.data ?? json;
    const groupId = raw?.id ?? raw?.groupId;
    const conversationId = raw?.conversationId ?? raw?.chatId ?? raw?.id;
    if (!groupId) return null;
    return {
      groupId: String(groupId),
      conversationId: String(conversationId),
      invitedUserIds: Array.isArray(raw?.invitedUserIds) ? raw.invitedUserIds.map(String) : [],
    };
  } catch {
    return null;
  }
}

export async function fetchGroupInfo(
  groupId: string,
  token: string,
): Promise<GroupInfo | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/${encodeURIComponent(groupId)}`,
      { headers: { Authorization: bearer(token) } },
    );
    const json = await res.json().catch(() => null);
    const raw = json?.responseObject ?? json?.data ?? json;
    if (!raw?.id) return null;
    return normalizeGroupInfo(raw as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function updateGroupInfo(
  groupId: string,
  updates: { name?: string; photoUrl?: string },
  token: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/${encodeURIComponent(groupId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify(updates),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** `invited`: they must say yes first. `waiting`: an admin must approve. Neither is in the group yet. */
export type AddMemberResult = 'added' | 'invited' | 'waiting' | 'declined' | 'failed';

export async function addGroupMember(
  groupId: string,
  userId: string,
  token: string,
): Promise<AddMemberResult> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/${encodeURIComponent(groupId)}/members`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ userId }),
      },
    );
    const answer = (await res.json().catch(() => null))?.responseObject;
    if (!res.ok) return answer?.code === 'INVITE_DECLINED' ? 'declined' : 'failed';
    return answer?.status === 'INVITED' ? 'invited' : answer?.status === 'PENDING' ? 'waiting' : 'added';
  } catch {
    return 'failed';
  }
}

export async function removeGroupMember(
  groupId: string,
  userId: string,
  token: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: bearer(token) },
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function setGroupMemberAdmin(
  groupId: string,
  userId: string,
  isAdmin: boolean,
  token: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ isAdmin }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function leaveGroup(
  groupId: string,
  token: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/${encodeURIComponent(groupId)}/members/me`,
      {
        method: 'DELETE',
        headers: { Authorization: bearer(token) },
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function uploadGroupPhoto(
  localUri: string,
  token: string,
): Promise<string | null> {
  try {
    const parts = localUri.split('/');
    const fileName = parts.pop() ?? `group-photo-${Date.now()}.jpg`;
    const formData = new FormData();
    formData.append('file', {
      uri: localUri,
      type: 'image/jpeg',
      name: fileName,
    } as unknown as Blob);
    const res = await fetch(`${API_BASE_URL}/api/v1/upload`, {
      method: 'POST',
      headers: { Authorization: bearer(token) },
      body: formData,
    });
    const json = await res.json().catch(() => null);
    const raw = json?.responseObject ?? json?.data ?? json;
    const url = raw?.url ?? raw?.responseObject?.url;
    return typeof url === 'string' ? url : null;
  } catch {
    return null;
  }
}

// ── Invite link ────────────────────────────────────────────────────────────────

export type GroupInvitePreview = {
  groupId: string;
  groupName: string;
  groupPhotoUrl: string | null;
  memberCount: number;
};

export async function generateGroupInviteLink(
  groupId: string,
  token: string,
): Promise<{ code: string; link: string } | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/${encodeURIComponent(groupId)}/invite-link`,
      { method: 'POST', headers: { Authorization: bearer(token) } },
    );
    const json = await res.json().catch(() => null);
    const raw = json?.responseObject ?? json;
    if (!raw?.code) return null;
    const code = String(raw.code);
    // Use the hopechat.chat domain — it's the app's own web presence so the
    // link is always clickable when shared outside the app (WhatsApp, SMS, etc.)
    // and opens HopeChat directly on devices that have it installed.
    const link = `https://hopechat.chat/group/join/${encodeURIComponent(code)}`;
    return { code, link };
  } catch {
    return null;
  }
}

export async function revokeGroupInviteLink(
  groupId: string,
  token: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/${encodeURIComponent(groupId)}/invite-link`,
      { method: 'DELETE', headers: { Authorization: bearer(token) } },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function getGroupByInviteCode(
  code: string,
): Promise<GroupInvitePreview | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/join/${encodeURIComponent(code)}`,
    );
    const json = await res.json().catch(() => null);
    const raw = json?.responseObject ?? json;
    if (!raw?.groupId) return null;
    return {
      groupId: String(raw.groupId),
      groupName: String(raw.groupName ?? ''),
      groupPhotoUrl: raw.groupPhotoUrl ?? null,
      memberCount: Number(raw.memberCount ?? 0),
    };
  } catch {
    return null;
  }
}

export async function joinGroupByCode(
  code: string,
  token: string,
): Promise<{ groupId: string } | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/groups/join/${encodeURIComponent(code)}`,
      { method: 'POST', headers: { Authorization: bearer(token) } },
    );
    const json = await res.json().catch(() => null);
    const raw = json?.responseObject ?? json;
    return raw?.groupId ? { groupId: String(raw.groupId) } : null;
  } catch {
    return null;
  }
}

/** Fire-and-forget: tell all group members there's an incoming group call. */
export type GroupCallState = {
  active: boolean;
  liveKitRoom: string | null;
  callKind: 'audio' | 'video' | null;
  startedByUserId: string | null;
  startedByName: string | null;
  participantCount: number;
};

/** Is a call already running in this group? Drives the "Join call" banner. */
export async function fetchGroupCallState(
  groupId: string,
  token: string,
): Promise<GroupCallState | null> {
  if (!token) return null;
  try {
    const base = API_BASE_URL.replace(/\/+$/, '');
    const res = await fetch(
      `${base}/api/v2/groups/${encodeURIComponent(groupId)}/hopechat-call-state`,
      { headers: { Authorization: bearer(token) } },
    );
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const data = json?.responseObject ?? json?.data ?? json;
    if (!data || typeof data !== 'object') return null;
    return {
      active: !!data.active,
      liveKitRoom: data.liveKitRoom ?? null,
      callKind: data.callKind ?? null,
      startedByUserId: data.startedByUserId ?? null,
      startedByName: data.startedByName ?? null,
      participantCount: Number(data.participantCount ?? 0),
    };
  } catch {
    return null;
  }
}

/**
 * Tell the server this member left the group call. The last one out ends it,
 * which is what writes the "Call ended" row and clears the join banner.
 */
export async function leaveGroupCall(
  groupId: string,
  token: string,
): Promise<void> {
  if (!token) return;
  try {
    const base = API_BASE_URL.replace(/\/+$/, '');
    await fetch(
      `${base}/api/v2/groups/${encodeURIComponent(groupId)}/hopechat-call-leave`,
      { method: 'POST', headers: { Authorization: bearer(token) } },
    );
  } catch {
    /* fire-and-forget */
  }
}

export async function notifyGroupCall(params: {
  groupId: string;
  liveKitRoom: string;
  callKind: 'audio' | 'video';
  token: string;
  /** Group name shown to callees on their incoming-call screen. */
  displayName?: string;
}): Promise<{ liveKitRoom: string; joinedExisting: boolean; refused?: false } | { refused: true; full: boolean; message: string } | null> {
  try {
    const base = API_BASE_URL.replace(/\/+$/, '');
    const res = await fetch(
      `${base}/api/v2/groups/${encodeURIComponent(params.groupId)}/hopechat-call-invite`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(params.token),
        },
        body: JSON.stringify({
          liveKitRoom: params.liveKitRoom,
          callKind: params.callKind,
          displayName: params.displayName,
        }),
      },
    );
    const json = await res.json().catch(() => null);
    // The server caps a group call at 10 people.
    if (res.status === 409 && json?.responseObject?.full) {
      return { refused: true, full: true, message: String(json?.message || 'This call is full.') };
    }
    // Only admins may start calls here, or I am muted. Nobody was rung, so the call screen must not open.
    if (res.status === 403 && ['CALLS_ADMINS_ONLY', 'MUTED'].includes(json?.responseObject?.code)) {
      return { refused: true, full: false, message: String(json?.message || 'You can’t start a call in this group.') };
    }
    if (!res.ok) return null;
    const data = json?.responseObject ?? json?.data ?? json;
    // The server decides the room: pressing call while a call is already running
    // returns THAT room so the member joins instead of starting a second one.
    if (data?.liveKitRoom) {
      return {
        liveKitRoom: String(data.liveKitRoom),
        joinedExisting: !!data.joinedExisting,
      };
    }
    return null;
  } catch {
    return null;
  }
}

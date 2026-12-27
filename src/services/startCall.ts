import { Toast } from '../components/Toast';
import { ensureCallPermissions } from '../utils/permissions';
import { resolveLiveKitRoomName } from '../utils/livekitRoomId';
import { clearCallCancelled } from './incomingCall/navigateIncomingCall';
import { notifyGroupCall } from './groupService';
import { notifyPeerIncomingHopeChatCall } from './invitePeerToHopeChatCall';

/**
 * Ring the other side, then open the call screen, for call buttons outside the chat itself. Opening the call screen
 * alone rings nobody. Same rules as the chat header: a refusal (blocked, request pending, group call full) stops here,
 * and a group call already running is joined instead of starting a second one.
 */
export async function startCall(p: {
  navigate: (screen: 'AudioCall' | 'VideoCall', params: any) => void;
  kind: 'audio' | 'video';
  token: string | null | undefined;
  conversationId: string;
  displayName: string;
  avatarUrl?: string | null;
  peerUserId?: string | null;
  localUserId?: string | null;
  isGroup: boolean;
}): Promise<void> {
  if (!p.token || !(await ensureCallPermissions(p.kind))) return;
  let room = resolveLiveKitRoomName({
    conversationId: p.conversationId,
    peerUserId: p.peerUserId,
    localUserId: p.localUserId,
    isGroup: p.isGroup,
  });
  // Room names repeat for the same people: an earlier cancelled call must not end this one.
  clearCallCancelled(room);
  if (p.isGroup) {
    const res = await notifyGroupCall({
      groupId: p.conversationId, liveKitRoom: room, callKind: p.kind, token: p.token, displayName: p.displayName,
    });
    if (res?.refused) return void Toast.show(res.message, 'error');
    if (res?.liveKitRoom) room = res.liveKitRoom;
  } else {
    const ring = await notifyPeerIncomingHopeChatCall({
      token: p.token, conversationId: p.conversationId, liveKitRoom: room, callKind: p.kind,
    });
    if (!ring.ok && ring.refused) return void Toast.show(ring.message, 'error');
  }
  p.navigate(p.kind === 'video' ? 'VideoCall' : 'AudioCall', {
    displayName: p.displayName,
    liveKitRoom: room,
    avatarUrl: p.avatarUrl ?? null,
    conversationId: p.conversationId,
    peerUserId: p.peerUserId ?? undefined,
    callDirection: 'outgoing',
    isGroupCall: p.isGroup,
  });
}

import { useSyncExternalStore } from 'react';
import { v2Request } from './v2Http';

/** A group that asked me to join ("Ask me first"). I am not in it, and see none of its messages, until I accept. */
export type GroupInvite = {
  groupId: string;
  groupName: string;
  groupPhotoUrl: string | null;
  memberCount: number;
  invitedByName: string;
};

let invites: GroupInvite[] = [];
let round = 0;
const listeners = new Set<() => void>();
const set = (next: GroupInvite[]) => { invites = next; listeners.forEach(l => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const groupInvites = () => invites;
export const useGroupInvites = () => useSyncExternalStore(subscribe, groupInvites);

/** Another account, or signed out: the last person's invites must not stay on screen. */
export function clearGroupInvites(): void {
  round += 1;
  if (invites.length) set([]);
}

// GET /api/v2/groups/invites. False when they could not be read; the ones shown stay.
export async function refreshGroupInvites(): Promise<boolean> {
  const mine = ++round;
  const r = await v2Request('GET', '/api/v2/groups/invites');
  // A newer read (or an account change) has taken over.
  if (mine !== round) return true;
  if (!r.ok || !Array.isArray(r.data?.invites)) return r.unavailable && r.status !== 0;
  set(r.data.invites.filter((x: any) => x?.groupId).map((x: any): GroupInvite => ({
    groupId: String(x.groupId),
    groupName: String(x.groupName || 'Group'),
    groupPhotoUrl: x.groupPhotoUrl || null,
    memberCount: Number(x.memberCount) || 0,
    invitedByName: String(x.invitedByName || 'Someone'),
  })));
  return true;
}

export type InviteAnswer = { ok: true; waiting: boolean } | { ok: false; gone: boolean; message: string };
const answering = new Map<string, Promise<InviteAnswer>>();

/** One answer per invite at a time, so a double tap sends one request. The card leaves once the server agreed. */
export function answerGroupInvite(groupId: string, answer: 'accept' | 'decline'): Promise<InviteAnswer> {
  const running = answering.get(groupId);
  if (running) return running;
  const p = (async (): Promise<InviteAnswer> => {
    const r = await v2Request('POST', `/api/v2/groups/invites/${encodeURIComponent(groupId)}/${answer}`);
    // 403: banned since. 404: no longer there. Neither can be answered again.
    const gone = r.status === 404 || r.status === 403;
    if (r.ok || gone) { round += 1; set(invites.filter(i => i.groupId !== groupId)); }
    return r.ok
      ? { ok: true, waiting: r.data?.status === 'PENDING' }
      : { ok: false, gone, message: (r.status && r.message) || 'Could not send your answer. Try again.' };
  })().finally(() => answering.delete(groupId));
  answering.set(groupId, p);
  return p;
}

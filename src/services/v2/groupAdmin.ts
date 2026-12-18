import { V2_MOCKS_ENABLED } from './mockFlag';
/**
 * Adapter for HopeChat 2.0 group management (backend guide section 11).
 * Real today (src/services/groupService.ts): admin true/false, remove, leave, invite link.
 * Everything else lives here: sample data only when V2_MOCKS_ENABLED, otherwise
 * empty / `{ ok: false, reason: 'unavailable' }` so screens never fake success.
 */

export type Role = 'OWNER' | 'ADMIN' | 'MEMBER';
export type RightKey = 'editInfo' | 'addMembers' | 'approveJoins' | 'pin' | 'deleteOthers' | 'ban';
export type Rights = Record<RightKey, boolean>;
export type Result = { ok: true } | { ok: false; reason: 'unavailable' | 'forbidden' };

export const RIGHT_KEYS: RightKey[] = ['editInfo', 'addMembers', 'approveJoins', 'pin', 'deleteOthers', 'ban'];
export const RIGHT_COPY: Record<RightKey, { title: string; sub: string }> = {
  editInfo: { title: 'Edit group info', sub: 'Name, photo and description' },
  addMembers: { title: 'Add members', sub: 'Invite people to the group' },
  approveJoins: { title: 'Approve join requests', sub: 'Let new people in' },
  pin: { title: 'Pin messages', sub: 'Keep important messages at the top' },
  deleteOthers: { title: 'Delete others’ messages', sub: 'Remove messages for everyone' },
  ban: { title: 'Remove and ban members', sub: 'Block people from rejoining' },
};

export const ALL_OFF: Rights = { editInfo: false, addMembers: false, approveJoins: false, pin: false, deleteOthers: false, ban: false };
export const ALL_ON: Rights = { editInfo: true, addMembers: true, approveJoins: true, pin: true, deleteOthers: true, ban: true };
/** New admins get the least power that still lets them help (risky ones off). */
export const DEFAULT_RIGHTS: Rights = { ...ALL_ON, deleteOthers: false, ban: false };

export type RightsPreset = 'Helper' | 'Moderator' | 'Custom';
export function presetRights(p: Exclude<RightsPreset, 'Custom'>): Rights {
  return p === 'Helper'
    ? { ...ALL_OFF, addMembers: true, approveJoins: true }
    : { ...ALL_ON, ban: false };
}
export function detectPreset(r: Rights): RightsPreset {
  const same = (a: Rights, b: Rights) => RIGHT_KEYS.every(k => a[k] === b[k]);
  if (same(r, presetRights('Helper'))) return 'Helper';
  if (same(r, presetRights('Moderator'))) return 'Moderator';
  return 'Custom';
}
export function rightsSummary(r: Rights): string {
  const n = RIGHT_KEYS.filter(k => r[k]).length;
  return n === RIGHT_KEYS.length ? `All ${n} rights` : `${n} of ${RIGHT_KEYS.length} rights`;
}

/** Role from today's real data: createdBy = owner, isAdmin = admin. */
export function roleOf(userId: string, createdBy: string | undefined, isAdmin: boolean | undefined): Role {
  if (createdBy && userId === createdBy) return 'OWNER';
  return isAdmin ? 'ADMIN' : 'MEMBER';
}
export const ROLE_LABEL: Record<Role, string> = { OWNER: 'Owner', ADMIN: 'Admin', MEMBER: 'Member' };

/* ───────── Member mute ───────── */
export type MuteDuration = '1h' | '8h' | '1d' | '7d' | 'forever';
export const MUTE_OPTIONS: { id: MuteDuration; label: string; ms: number | null }[] = [
  { id: '1h', label: '1 hour', ms: 3600e3 },
  { id: '8h', label: '8 hours', ms: 8 * 3600e3 },
  { id: '1d', label: '1 day', ms: 24 * 3600e3 },
  { id: '7d', label: '7 days', ms: 7 * 24 * 3600e3 },
  { id: 'forever', label: 'Until I unmute', ms: null },
];
export function muteLabel(mutedUntil: number | null | undefined, now = Date.now()): string | null {
  if (mutedUntil == null) return null;
  if (mutedUntil === Infinity) return 'Muted until unmuted';
  const left = mutedUntil - now;
  if (left <= 0) return null;
  const h = Math.ceil(left / 3600e3);
  return h < 24 ? `Muted for ${h} hour${h === 1 ? '' : 's'}` : `Muted for ${Math.ceil(h / 24)} days`;
}

/* ───────── Permissions / slow mode ───────── */
export type Who = 'ALL' | 'ADMINS';
export type Permissions = {
  whoCanSend: Who; whoCanEditInfo: Who; whoCanAdd: Who; whoCanPin: Who;
  slowModeSeconds: number; approveNewMembers: boolean;
};
export const SLOW_OPTIONS = [0, 10, 30, 60, 300, 900, 3600];
export function slowLabel(s: number): string {
  if (s <= 0) return 'Off';
  if (s < 60) return `${s} seconds`;
  if (s < 3600) return `${s / 60} minute${s === 60 ? '' : 's'}`;
  return '1 hour';
}

/* ───────── Invite ───────── */
export type InviteLimits = { expiresDays: number | null; maxUses: number | null };
export function inviteSummary(l: InviteLimits): string {
  const d = l.expiresDays == null ? null : `${l.expiresDays} day${l.expiresDays === 1 ? '' : 's'}`;
  const u = l.maxUses == null ? null : `${l.maxUses} ${l.maxUses === 1 ? 'person' : 'people'}`;
  if (!d && !u) return 'This link never expires and has no use limit.';
  if (d && u) return `This link stops working after ${d} or ${u}, whichever comes first.`;
  return `This link stops working after ${d ?? u}.`;
}

export type JoinRequest = { id: string; userId: string; name: string; note: string };
export type GroupAction = { id: string; kind: 'Members' | 'Settings' | 'Messages'; icon: 'userx' | 'mute' | 'pin' | 'shield' | 'lock' | 'link'; text: string; by: 'Owner' | 'Admin'; day: 'Today' | 'Yesterday'; time: string };

/* ───────── In-memory sample state (mocks only) ───────── */
const unavailable: Result = { ok: false, reason: 'unavailable' };
const ok: Result = { ok: true };
type Store = {
  rights: Record<string, Rights>;
  mutes: Record<string, number>;
  perms: Permissions;
  limits: InviteLimits;
  requests: JoinRequest[];
};
const store: Store = {
  rights: {},
  mutes: {},
  perms: { whoCanSend: 'ALL', whoCanEditInfo: 'ALL', whoCanAdd: 'ADMINS', whoCanPin: 'ADMINS', slowModeSeconds: 0, approveNewMembers: false },
  limits: { expiresDays: null, maxUses: null },
  // MOCK(backend): GET /api/v2/groups/:groupId/join-requests
  requests: [
    { id: 'r1', userId: 'u-r1', name: 'Farhana Akter', note: '2 mutual friends · 1h ago' },
    { id: 'r2', userId: 'u-r2', name: 'Mahbub Alam', note: 'Dhaka University · 3h ago' },
    { id: 'r3', userId: 'u-r3', name: 'Ayesha Rahman', note: 'Friend of a member · yesterday' },
  ],
};
export function __resetGroupAdminMocks() {
  store.rights = {}; store.mutes = {}; store.limits = { expiresDays: null, maxUses: null };
  store.perms = { whoCanSend: 'ALL', whoCanEditInfo: 'ALL', whoCanAdd: 'ADMINS', whoCanPin: 'ADMINS', slowModeSeconds: 0, approveNewMembers: false };
  store.requests = [
    { id: 'r1', userId: 'u-r1', name: 'Farhana Akter', note: '2 mutual friends · 1h ago' },
    { id: 'r2', userId: 'u-r2', name: 'Mahbub Alam', note: 'Dhaka University · 3h ago' },
    { id: 'r3', userId: 'u-r3', name: 'Ayesha Rahman', note: 'Friend of a member · yesterday' },
  ];
}
/** True when admin features beyond admin on/off can really be saved. */
export const adminFeaturesLive = (): boolean => V2_MOCKS_ENABLED;

// MOCK(backend): GET /api/v2/groups/:groupId/admins -> rights per admin
export async function getAdminRights(_g: string, userId: string): Promise<Rights> {
  return store.rights[userId] ?? DEFAULT_RIGHTS;
}
// MOCK(backend): PUT /api/v2/groups/:groupId/admins/:userId/rights (owner only)
export async function setAdminRights(_g: string, userId: string, r: Rights): Promise<Result> {
  if (!V2_MOCKS_ENABLED) return unavailable;
  store.rights[userId] = r;
  return ok;
}
// MOCK(backend): PUT /api/v2/groups/:groupId/members/:userId/mute { duration } ; DELETE to unmute
export async function muteMember(_g: string, userId: string, d: MuteDuration | null): Promise<Result> {
  if (!V2_MOCKS_ENABLED) return unavailable;
  if (d === null) { delete store.mutes[userId]; return ok; }
  const ms = MUTE_OPTIONS.find(o => o.id === d)?.ms ?? null;
  store.mutes[userId] = ms == null ? Infinity : Date.now() + ms;
  return ok;
}
export function getMutedUntil(userId: string): number | null {
  return store.mutes[userId] ?? null;
}
// MOCK(backend): GET /api/v2/groups/:groupId  (whoCan*, slowModeSeconds, approveNewMembers)
export async function getGroupPermissions(_g: string): Promise<Permissions> {
  return { ...store.perms };
}
// MOCK(backend): PATCH /api/v2/groups/:groupId { whoCanSend, whoCanEditInfo, whoCanAdd, whoCanPin, slowModeSeconds, approveNewMembers }
export async function updateGroupPermissions(_g: string, patch: Partial<Permissions>): Promise<Result> {
  if (!V2_MOCKS_ENABLED) return unavailable;
  store.perms = { ...store.perms, ...patch };
  return ok;
}
// MOCK(backend): GET /api/v2/groups/:groupId/invite-link -> { expiresAt, maxUses, useCount, requiresApproval }
export async function getInviteLimits(_g: string): Promise<InviteLimits & { joined: number }> {
  return { ...store.limits, joined: V2_MOCKS_ENABLED ? 14 : 0 };
}
// MOCK(backend): POST /api/v2/groups/:groupId/invite-link { expiresAt, maxUses }
export async function setInviteLimits(_g: string, l: InviteLimits): Promise<Result> {
  if (!V2_MOCKS_ENABLED) return unavailable;
  store.limits = l;
  return ok;
}
export async function getJoinRequests(_g: string): Promise<JoinRequest[]> {
  return V2_MOCKS_ENABLED ? [...store.requests] : [];
}
// MOCK(backend): POST /api/v2/groups/:groupId/join-requests/decide { ids, decision }
export async function decideJoinRequests(_g: string, ids: string[], decision: 'approve' | 'decline'): Promise<Result> {
  if (!V2_MOCKS_ENABLED) return unavailable;
  store.requests = store.requests.filter(r => !ids.includes(r.id));
  void decision;
  return ok;
}
// MOCK(backend): GET /api/v2/groups/:groupId/actions?cursor= (admins only, 30 days)
export async function getGroupActions(_g: string): Promise<GroupAction[]> {
  if (!V2_MOCKS_ENABLED) return [];
  return [
    { id: 'a1', kind: 'Members', icon: 'userx', text: 'An admin removed a member', by: 'Admin', day: 'Today', time: '10:42 AM' },
    { id: 'a2', kind: 'Members', icon: 'mute', text: 'An admin muted a member for 1 day', by: 'Admin', day: 'Today', time: '9:15 AM' },
    { id: 'a3', kind: 'Messages', icon: 'pin', text: 'An admin pinned a message', by: 'Admin', day: 'Today', time: '8:50 AM' },
    { id: 'a4', kind: 'Members', icon: 'shield', text: 'The owner made a member an admin', by: 'Owner', day: 'Yesterday', time: '6:20 PM' },
    { id: 'a5', kind: 'Settings', icon: 'lock', text: 'The owner turned on Approve new members', by: 'Owner', day: 'Yesterday', time: '6:18 PM' },
    { id: 'a6', kind: 'Settings', icon: 'link', text: 'The owner reset the invite link', by: 'Owner', day: 'Yesterday', time: '4:02 PM' },
  ];
}

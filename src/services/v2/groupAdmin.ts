import { V2_MOCKS_ENABLED } from './mockFlag';
import { enc, mapFailure, mutedUntilMs, v2Request, type V2Failure } from './v2Http';
/**
 * Adapter for HopeChat 2.0 group management (backend guide section 11).
 * Real today (src/services/groupService.ts): admin true/false, remove, leave, invite link.
 * Everything else lives here: sample data only when V2_MOCKS_ENABLED, otherwise
 * empty / `{ ok: false, reason: 'unavailable' }` so screens never fake success.
 */

export type Role = 'OWNER' | 'ADMIN' | 'MEMBER';
export type RightKey = 'editInfo' | 'addMembers' | 'approveJoins' | 'pin' | 'deleteOthers' | 'ban';
export type Rights = Record<RightKey, boolean>;
export type Result = { ok: true } | V2Failure;

export const RIGHT_KEYS: RightKey[] = ['editInfo', 'addMembers', 'approveJoins', 'pin', 'deleteOthers', 'ban'];
export const RIGHT_COPY: Record<RightKey, { title: string; sub: string }> = {
  editInfo: { title: 'Edit Group Info', sub: 'Name, photo and description' },
  addMembers: { title: 'Add Members', sub: 'Invite people to the group' },
  approveJoins: { title: 'Approve Join Requests', sub: 'Let new people in' },
  pin: { title: 'Pin Messages', sub: 'Keep important messages at the top' },
  deleteOthers: { title: 'Delete Others’ Messages', sub: 'Remove messages for everyone' },
  ban: { title: 'Remove and Ban Members', sub: 'Block people from rejoining' },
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
  return h < 24 ? `Muted for ${h} hour${h === 1 ? '' : 's'}` : `Muted for ${Math.ceil(h / 24)} day${Math.ceil(h / 24) === 1 ? '' : 's'}`;
}

/* ───────── Permissions / slow mode ───────── */
export type Who = 'ALL' | 'ADMINS';
export type Permissions = {
  whoCanSend: Who; whoCanEditInfo: Who; whoCanAdd: Who; whoCanPin: Who;
  slowModeSeconds: number; approveNewMembers: boolean;
  /** Missing while the server does not have it yet: the choice is hidden then. */
  whoCanCall?: Who;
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

/**
 * Honest toast text for a failed group write. 'unavailable' (release build, the
 * server has no such endpoint yet) says so plainly; any other failure says it
 * could not be saved and may succeed on a retry. Never a silent no-op.
 */
export function groupWriteFailureText(r: Result, what = 'This change'): string {
  if (r.ok) return '';
  if (r.reason === 'unavailable') return `${what} is not available yet. Nothing was changed.`;
  if (r.reason === 'forbidden') return `You do not have permission to change this.`;
  return `${what} could not be saved. Try again.`;
}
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

const base = (g: string) => `/api/v2/groups/${enc(g)}`;
const DAY = 24 * 3600e3;

/** Write helper: real reply -> ok / friendly failure; missing endpoint -> mock (dev) or unavailable. */
async function write(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body: unknown,
  mock: () => void,
  onOk?: (data: any) => void,
): Promise<Result> {
  const r = await v2Request(method, path, body);
  if (r.ok) { onOk?.(r.data); return ok; }
  if (r.unavailable) {
    if (!V2_MOCKS_ENABLED) return unavailable;
    mock();
    return ok;
  }
  return mapFailure(r);
}

// GET /api/v2/groups/:groupId/admins -> [{ userId, rights }]
export async function getAdminRights(g: string, userId: string): Promise<Rights> {
  const r = await v2Request('GET', `${base(g)}/admins`);
  if (r.ok && Array.isArray(r.data)) {
    const row = r.data.find((a: any) => String(a?.userId) === userId);
    if (row?.rights) return { ...ALL_OFF, ...row.rights };
    return DEFAULT_RIGHTS;
  }
  return r.unavailable ? (store.rights[userId] ?? DEFAULT_RIGHTS) : DEFAULT_RIGHTS;
}
// PUT /api/v2/groups/:groupId/admins/:userId/rights { rights } (owner only)
export async function setAdminRights(g: string, userId: string, rights: Rights): Promise<Result> {
  return write('PUT', `${base(g)}/admins/${enc(userId)}/rights`, { rights }, () => { store.rights[userId] = rights; });
}
// PUT /api/v2/groups/:groupId/members/:userId/mute { duration } ; DELETE to unmute
export async function muteMember(g: string, userId: string, d: MuteDuration | null): Promise<Result> {
  const path = `${base(g)}/members/${enc(userId)}/mute`;
  const local = () => {
    if (d === null) { delete store.mutes[userId]; return; }
    const ms = MUTE_OPTIONS.find(o => o.id === d)?.ms ?? null;
    store.mutes[userId] = ms == null ? Infinity : Date.now() + ms;
  };
  return write(d === null ? 'DELETE' : 'PUT', path, d === null ? undefined : { duration: d }, local, data => {
    if (d === null) { delete store.mutes[userId]; return; }
    const until = mutedUntilMs(data?.mutedUntil);
    if (until != null) store.mutes[userId] = until; else local();
  });
}
export function getMutedUntil(userId: string): number | null {
  return store.mutes[userId] ?? null;
}
// GET /api/v2/groups/:groupId -> permissions { whoCan*, slowModeSeconds, approveNewMembers }
export async function getGroupPermissions(g: string): Promise<Permissions> {
  const r = await v2Request('GET', base(g));
  const p = r.ok ? r.data?.permissions : null;
  if (p && typeof p === 'object') {
    store.perms = { ...store.perms, ...p };
    return { ...store.perms };
  }
  return { ...store.perms };
}
// PATCH /api/v2/groups/:groupId { whoCanSend, whoCanEditInfo, whoCanAdd, whoCanPin, slowModeSeconds, approveNewMembers }
export async function updateGroupPermissions(g: string, patch: Partial<Permissions>): Promise<Result> {
  return write('PATCH', base(g), patch, () => { store.perms = { ...store.perms, ...patch }; }, data => {
    store.perms = { ...store.perms, ...(data?.permissions ?? patch) };
  });
}
// GET /api/v2/groups/:groupId/invite-link -> { expiresAt, maxUses, useCount, requiresApproval }
export async function getInviteLimits(g: string): Promise<InviteLimits & { joined: number }> {
  const r = await v2Request('GET', `${base(g)}/invite-link`);
  if (r.ok && r.data) {
    const exp = r.data.expiresAt ? new Date(r.data.expiresAt).getTime() : null;
    const limits: InviteLimits = {
      expiresDays: exp == null || !Number.isFinite(exp) ? null : Math.max(1, Math.ceil((exp - Date.now()) / DAY)),
      maxUses: typeof r.data.maxUses === 'number' ? r.data.maxUses : null,
    };
    store.limits = limits;
    return { ...limits, joined: Number(r.data.useCount) || 0 };
  }
  return { ...store.limits, joined: V2_MOCKS_ENABLED && r.unavailable ? 14 : 0 };
}
// POST /api/v2/groups/:groupId/invite-link { expiresAt, maxUses }
export async function setInviteLimits(g: string, l: InviteLimits): Promise<Result> {
  const body = { expiresAt: l.expiresDays == null ? null : new Date(Date.now() + l.expiresDays * DAY).toISOString(), maxUses: l.maxUses };
  return write('POST', `${base(g)}/invite-link`, body, () => { store.limits = l; }, () => { store.limits = l; });
}
function ago(iso: unknown): string {
  const t = new Date(String(iso)).getTime();
  if (!Number.isFinite(t)) return '';
  const m = Math.max(1, Math.round((Date.now() - t) / 60e3));
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}
// GET /api/v2/groups/:groupId/join-requests -> [{ id, userId, name, createdAt }]
/** null = the load failed (not the same as an empty list). */
export async function fetchJoinRequests(g: string): Promise<JoinRequest[] | null> {
  const r = await v2Request('GET', `${base(g)}/join-requests`);
  if (r.ok && Array.isArray(r.data)) {
    return r.data.map((x: any) => ({ id: String(x.id), userId: String(x.userId), name: String(x.name ?? 'Someone'), note: ago(x.createdAt) }));
  }
  return r.unavailable && V2_MOCKS_ENABLED ? [...store.requests] : null;
}
export async function getJoinRequests(g: string): Promise<JoinRequest[]> {
  return (await fetchJoinRequests(g)) ?? [];
}
// POST /api/v2/groups/:groupId/join-requests/decide { ids, decision }
export async function decideJoinRequests(g: string, ids: string[], decision: 'approve' | 'decline'): Promise<Result> {
  return write('POST', `${base(g)}/join-requests/decide`, { ids, decision }, () => {
    store.requests = store.requests.filter(r => !ids.includes(r.id));
  });
}
const ICONS: Record<string, GroupAction['icon']> = {
  REMOVE: 'userx', BAN: 'userx', DECLINE: 'userx', APPROVE: 'userx', MUTE: 'mute', UNMUTE: 'mute', PIN: 'pin', UNPIN: 'pin',
  PROMOTE: 'shield', DEMOTE: 'shield', RIGHTS: 'shield', TRANSFER: 'shield', PERMS: 'lock', INVITE: 'link', INVITE_RESET: 'link', DELETE_MSG: 'userx',
};
const KINDS = ['Members', 'Settings', 'Messages'];
// GET /api/v2/groups/:groupId/actions?cursor= (admins only, 30 days)
/** null = the load failed (not the same as an empty list). */
export async function fetchGroupActions(g: string): Promise<GroupAction[] | null> {
  const r = await v2Request('GET', `${base(g)}/actions`);
  if (r.ok && Array.isArray(r.data?.actions)) {
    const startOfToday = new Date().setHours(0, 0, 0, 0);
    return r.data.actions.map((a: any): GroupAction => {
      const t = new Date(a.createdAt);
      const day = t.getTime() >= startOfToday ? 'Today' : 'Yesterday';
      return {
        id: String(a.id),
        kind: (KINDS.includes(a.kind) ? a.kind : 'Members') as GroupAction['kind'],
        icon: ICONS[a.action] ?? 'shield',
        text: `${a.by === 'Owner' ? 'The owner' : 'An admin'} ${a.text}`,
        by: a.by === 'Owner' ? 'Owner' : 'Admin',
        day,
        time: t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      };
    });
  }
  if (!(r.unavailable && V2_MOCKS_ENABLED)) return null;
  // MOCK(backend): sample actions shown only while the endpoint is missing, in dev builds.
  return [
    { id: 'a1', kind: 'Members', icon: 'userx', text: 'An admin removed a member', by: 'Admin', day: 'Today', time: '10:42 AM' },
    { id: 'a2', kind: 'Members', icon: 'mute', text: 'An admin muted a member for 1 day', by: 'Admin', day: 'Today', time: '9:15 AM' },
    { id: 'a3', kind: 'Messages', icon: 'pin', text: 'An admin pinned a message', by: 'Admin', day: 'Today', time: '8:50 AM' },
    { id: 'a4', kind: 'Members', icon: 'shield', text: 'The owner made a member an admin', by: 'Owner', day: 'Yesterday', time: '6:20 PM' },
    { id: 'a5', kind: 'Settings', icon: 'lock', text: 'The owner turned on Approve new members', by: 'Owner', day: 'Yesterday', time: '6:18 PM' },
    { id: 'a6', kind: 'Settings', icon: 'link', text: 'The owner reset the invite link', by: 'Owner', day: 'Yesterday', time: '4:02 PM' },
  ];
}
export async function getGroupActions(g: string): Promise<GroupAction[]> {
  return (await fetchGroupActions(g)) ?? [];
}

/* ───────── Can I send here? (announcement mode and mute) ───────── */

export type SendState =
  | { canSend: true }
  | { canSend: false; reason: 'announcement' }
  | { canSend: false; reason: 'muted'; mutedUntil: number | null };

/** Who may type, from the group's role, who-can-send setting and my mute. Owners and admins always may. Pure. */
export function sendStateFrom(role: Role, whoCanSend: Who, mutedUntil: number | null, now = Date.now()): SendState {
  if (role !== 'MEMBER') return { canSend: true };
  if (mutedUntil != null && (mutedUntil === Infinity || mutedUntil > now)) return { canSend: false, reason: 'muted', mutedUntil };
  if (whoCanSend === 'ADMINS') return { canSend: false, reason: 'announcement' };
  return { canSend: true };
}

/** The line shown in place of the composer, or null when typing is allowed. */
export function sendStateCopy(s: SendState, now = Date.now()): string | null {
  if (s.canSend) return null;
  if (s.reason === 'announcement') return 'Only admins can send messages';
  if (s.mutedUntil == null || s.mutedUntil === Infinity) return "You're muted in this group";
  const d = new Date(s.mutedUntil);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return `You're muted until ${sameDay ? time : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`}`;
}

/** A refused send (status + body) -> the state it proves, or null when it is some other refusal. Pure. */
export function sendStateFromRefusal(status: number, body: any): SendState | null {
  const f = mapFailure({ status, unavailable: false, errorBody: body, message: '' });
  if (f.reason === 'announcement_only') return { canSend: false, reason: 'announcement' };
  if (f.reason === 'muted') return { canSend: false, reason: 'muted', mutedUntil: f.mutedUntil };
  return null;
}

/** Groups where only admins may start a call and I am not one, as last read from the server. */
const callsOff = new Map<string, boolean>();
export const groupCallsOff = (g: string): boolean => callsOff.get(String(g)) === true;

// GET /api/v2/groups/:groupId -> { myRole, permissions.whoCanSend }; GET .../members (mutedUntil) only when it can matter.
export async function getMySendState(g: string, myUserId: string): Promise<SendState> {
  const r = await v2Request('GET', base(g));
  if (!r.ok || !r.data) return { canSend: true };
  const role: Role = r.data.myRole === 'OWNER' || r.data.myRole === 'ADMIN' ? r.data.myRole : 'MEMBER';
  if (r.data.permissions) store.perms = { ...store.perms, ...r.data.permissions };
  callsOff.set(String(g), role === 'MEMBER' && r.data.permissions?.whoCanCall === 'ADMINS');
  const who: Who = r.data.permissions?.whoCanSend === 'ADMINS' ? 'ADMINS' : 'ALL';
  let until: number | null = null;
  if (role === 'MEMBER') {
    let cursor: string | null = null;
    for (let i = 0; i < 5; i++) {
      const m = await v2Request('GET', `${base(g)}/members?limit=100${cursor ? `&cursor=${enc(cursor)}` : ''}`);
      if (!m.ok) break;
      const mine = (m.data?.members ?? []).find((x: any) => String(x?.userId) === String(myUserId));
      if (mine) { until = mutedUntilMs(mine.mutedUntil); break; }
      cursor = m.data?.nextCursor ? String(m.data.nextCursor) : null;
      if (!cursor) break;
    }
  }
  return sendStateFrom(role, who, until);
}

/** Tells the open thread that the server just refused a send, so its composer can lock at once. */
type BlockedListener = (s: SendState) => void;
const blockedListeners = new Map<string, Set<BlockedListener>>();
export function onSendBlocked(chatId: string, fn: BlockedListener): () => void {
  const set = blockedListeners.get(chatId) ?? new Set();
  set.add(fn);
  blockedListeners.set(chatId, set);
  return () => { set.delete(fn); };
}
export function emitSendBlocked(chatId: string, s: SendState): void {
  blockedListeners.get(chatId)?.forEach(fn => fn(s));
}

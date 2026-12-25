/**
 * iPhone calls that came by VoIP push, by the CallKit uuid the push carried.
 *
 * CallKit answers and hangs up by uuid only, and on a cold start its events can reach JavaScript
 * before the push itself does, or a second time when the listeners attach again.
 */
type CallData = Record<string, string>;

const seen = new Set<string>();
const ringing = new Map<string, CallData>();
const inCall = new Map<string, string>();
const answeredEarly = new Set<string>();

const key = (uuid: string) => uuid.toLowerCase();
const roomOf = (data: CallData) => data.liveKitRoom || data.room || '';

/** `answer`: the person had already answered on the lock screen. `seen`: a repeat of an old push. */
export function noteVoipPush(uuid: string, data: CallData): 'ring' | 'answer' | 'seen' {
  const id = key(uuid);
  if (seen.has(id)) return 'seen';
  seen.add(id);
  if (answeredEarly.delete(id)) {
    inCall.set(id, roomOf(data));
    return 'answer';
  }
  ringing.set(id, data);
  return 'ring';
}

/** Answered on the CallKit screen. Null when the push has not arrived here yet, or for a repeat. */
export function noteCallKitAnswer(uuid: string): CallData | null {
  const id = key(uuid);
  const data = ringing.get(id);
  if (!data) {
    if (!seen.has(id)) answeredEarly.add(id);
    return null;
  }
  ringing.delete(id);
  inCall.set(id, roomOf(data));
  return data;
}

/** Red button on the CallKit screen: a decline while ringing, a hang-up during the call. */
export function noteCallKitEnd(
  uuid: string,
): { kind: 'decline'; data: CallData } | { kind: 'hangup'; room: string } | null {
  const id = key(uuid);
  answeredEarly.delete(id);
  const data = ringing.get(id);
  if (data) {
    ringing.delete(id);
    return { kind: 'decline', data };
  }
  const room = inCall.get(id);
  if (!room) return null;
  inCall.delete(id);
  return { kind: 'hangup', room };
}

export function isVoipRinging(uuid: string): boolean {
  return ringing.has(key(uuid));
}

/** The uuids still ringing for this room (sent up to `endedAt`); they are forgotten, so the caller must end them. */
export function takeRingingForRoom(room: string, endedAt = Infinity): string[] {
  const out = [...ringing].filter(([, data]) => roomOf(data) === room && (Number(data.ts) || 0) <= endedAt).map(([id]) => id);
  out.forEach(id => ringing.delete(id));
  return out;
}

/** The uuids of this room's answered calls; they are forgotten, so the caller must end them. */
export function takeCallsForRoom(room: string): string[] {
  const out = [...inCall].filter(([, r]) => r === room).map(([id]) => id);
  out.forEach(id => inCall.delete(id));
  return out;
}

/**
 * Pure mapping from real call signals to what the call screen says.
 * `connection` is LiveKit's ConnectionState value ('connecting' | 'connected'
 * | 'reconnecting' | 'disconnected'); `peerRinging` is true only after the
 * socket 'call_ringing' event for this room.
 */
export type CallPhase =
  | 'calling'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'ended';

export function deriveCallPhase(p: {
  connection: string;
  outgoing: boolean;
  peerRinging: boolean;
  hasRemote: boolean;
}): CallPhase {
  if (p.connection === 'disconnected') return 'ended';
  if (p.connection === 'reconnecting') return 'reconnecting';
  if (p.connection === 'connected' && p.hasRemote) return 'connected';
  if (p.outgoing) return p.peerRinging ? 'ringing' : 'calling';
  return 'connecting';
}

export function phaseLabel(phase: CallPhase): string {
  switch (phase) {
    case 'calling':
      return 'Calling…';
    case 'ringing':
      return 'Ringing…';
    case 'connecting':
      return 'Connecting…';
    case 'reconnecting':
      return 'Reconnecting…';
    case 'ended':
      return 'Call ended';
    default:
      return '';
  }
}

/** Timer line: paused while reconnecting, blank until someone answers. */
export function timerLine(phase: CallPhase, clock: string): string {
  if (!clock) return '';
  return phase === 'reconnecting' ? `${clock} · paused` : clock;
}

/** True when a media-device failure message means the OS blocked mic/camera. */
export function isPermissionFailure(failure: unknown): boolean {
  const msg = typeof failure === 'string' ? failure : String((failure as { message?: unknown })?.message ?? '');
  return /permission|NotAllowed|denied|not authorized/i.test(msg);
}

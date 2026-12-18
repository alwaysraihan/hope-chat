import { deriveCallPhase, phaseLabel, timerLine, isPermissionFailure } from '../src/components/call/callPhase';

const base = { outgoing: true, peerRinging: false, hasRemote: false };

describe('deriveCallPhase', () => {
  it('says Calling before call_ringing and Ringing after', () => {
    expect(deriveCallPhase({ ...base, connection: 'connecting' })).toBe('calling');
    expect(deriveCallPhase({ ...base, connection: 'connected' })).toBe('calling');
    expect(deriveCallPhase({ ...base, connection: 'connected', peerRinging: true })).toBe('ringing');
  });
  it('is connected only with a remote participant', () => {
    expect(deriveCallPhase({ ...base, connection: 'connected', hasRemote: true })).toBe('connected');
  });
  it('maps reconnecting and disconnected', () => {
    expect(deriveCallPhase({ ...base, connection: 'reconnecting', hasRemote: true })).toBe('reconnecting');
    expect(deriveCallPhase({ ...base, connection: 'disconnected' })).toBe('ended');
  });
  it('does not claim ringing for incoming calls', () => {
    expect(deriveCallPhase({ outgoing: false, peerRinging: false, hasRemote: false, connection: 'connected' })).toBe('connecting');
  });
});

describe('labels', () => {
  it('labels phases', () => {
    expect(phaseLabel('calling')).toBe('Calling…');
    expect(phaseLabel('ringing')).toBe('Ringing…');
    expect(phaseLabel('connected')).toBe('');
  });
  it('pauses the timer line while reconnecting', () => {
    expect(timerLine('reconnecting', '12:48')).toBe('12:48 · paused');
    expect(timerLine('connected', '12:48')).toBe('12:48');
    expect(timerLine('calling', '')).toBe('');
  });
  it('detects permission failures', () => {
    expect(isPermissionFailure('NotAllowedError: Permission denied')).toBe(true);
    expect(isPermissionFailure('device busy')).toBe(false);
  });
});

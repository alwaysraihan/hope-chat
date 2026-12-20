import { emitActiveCallStatus, takeTalkSeconds } from '../activeCallStatusBus';

const base = { kind: 'audio', status: 'connected', peerName: 'P' } as const;

describe('takeTalkSeconds', () => {
  it('counts from the first connect and reports once', () => {
    emitActiveCallStatus({ ...base, liveKitRoom: 'r1', connectedAtMs: 1_000 } as never);
    emitActiveCallStatus({ ...base, liveKitRoom: 'r1', connectedAtMs: 9_000 } as never);
    expect(takeTalkSeconds('r1', 16_000)).toBe(15);
    expect(takeTalkSeconds('r1', 20_000)).toBeUndefined();
  });
  it('is undefined for a call that never connected', () => {
    emitActiveCallStatus({ ...base, liveKitRoom: 'r2', status: 'ringing' } as never);
    expect(takeTalkSeconds('r2')).toBeUndefined();
  });
});

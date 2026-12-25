import { parseIncomingCallPayload } from '../src/services/incomingCall/payload';
import {
  isVoipRinging,
  noteCallKitAnswer,
  noteCallKitEnd,
  noteVoipPush,
  takeCallsForRoom,
  takeRingingForRoom,
} from '../src/services/incomingCall/voipCalls';

test('answered on the lock screen, then ended there: one accept, one hang-up', () => {
  expect(noteVoipPush('a1', { liveKitRoom: 'r1' })).toBe('ring');
  expect(noteCallKitAnswer('A1')).toEqual({ liveKitRoom: 'r1' });
  expect(noteCallKitAnswer('a1')).toBeNull();
  expect(noteCallKitEnd('a1')).toEqual({ kind: 'hangup', room: 'r1' });
  expect(noteCallKitEnd('a1')).toBeNull();
});

test('a closed app gets the answer before the push', () => {
  expect(noteCallKitAnswer('b1')).toBeNull();
  expect(noteVoipPush('b1', { liveKitRoom: 'r2' })).toBe('answer');
  expect(takeCallsForRoom('r2')).toEqual(['b1']);
});

test('red button while ringing is a decline', () => {
  noteVoipPush('c1', { liveKitRoom: 'r3' });
  expect(noteCallKitEnd('c1')).toEqual({ kind: 'decline', data: { liveKitRoom: 'r3' } });
});

test('a cancelled ring is ended once, and an old push never rings again', () => {
  noteVoipPush('d1', { liveKitRoom: 'r4' });
  expect(isVoipRinging('d1')).toBe(true);
  expect(takeRingingForRoom('r4')).toEqual(['d1']);
  expect(isVoipRinging('d1')).toBe(false);
  expect(noteVoipPush('d1', { liveKitRoom: 'r4' })).toBe('seen');
});

test('answering near the end of the ring still joins the call', () => {
  const old = { type: 'incoming_call', liveKitRoom: 'r', ts: String(Date.now() - 45_000) };
  expect(parseIncomingCallPayload(old)?.liveKitRoom).toBe('r');
  const dead = { ...old, ts: String(Date.now() - 90_000) };
  expect(parseIncomingCallPayload(dead)).toBeNull();
  expect(parseIncomingCallPayload(dead, { anyAge: true })?.liveKitRoom).toBe('r');
});

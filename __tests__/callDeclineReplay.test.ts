// @ts-nocheck
jest.mock('@react-navigation/native', () => ({ StackActions: {} }));
jest.mock('../src/services/livekit/activeCallRegistry', () => ({ getActiveCall: () => null }));
jest.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => false } }));
import * as fs from 'fs';
import * as path from 'path';
import { isDeclineOutdated, parseIncomingCallPayload } from '../src/services/incomingCall/payload';

const call = (ts, room = 'dm_1_2') => ({ type: 'incoming_call', liveKitRoom: room, ts: String(ts) });
const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

describe('a decline sent again when the app opens', () => {
  it('leaves a newer call from the same person alone', () => {
    expect(isDeclineOutdated(call(1000), [call(2000)])).toBe(true);
    expect(isDeclineOutdated(call(1000), [null, call(2000)])).toBe(true);
    // No server time on the new ring: never risk ending it.
    expect(isDeclineOutdated(call(1000), [{ type: 'incoming_call', liveKitRoom: 'dm_1_2' }])).toBe(true);
  });
  it('still goes out when nothing newer is there', () => {
    expect(isDeclineOutdated(call(1000), [null, undefined])).toBe(false);
    expect(isDeclineOutdated(call(1000), [call(1000)])).toBe(false);
    expect(isDeclineOutdated(call(1000), [call(2000, 'dm_1_3')])).toBe(false);
  });
});

it('a live decline is read whatever the clock of the phone says', () => {
  const old = call(Date.now() - 10 * 60_000);
  expect(parseIncomingCallPayload(old)).toBeNull();
  expect(parseIncomingCallPayload(old, { anyAge: true })?.liveKitRoom).toBe('dm_1_2');
  expect(read('components/IncomingCallListener.tsx').match(/processRejectPayload\([^)]*\{ live: true \}\)/g)).toHaveLength(2);
});

it('Hang up on the notification leaves the call on this phone before anything else', () => {
  const src = read('services/incomingCall/registerBackgroundHandlers.ts');
  const hangup = src.slice(src.indexOf('actionId === HANGUP_ACTION_ID'));
  expect(hangup.indexOf('endActiveCallForRemoteHangup(room)')).toBeGreaterThan(0);
  expect(hangup.indexOf('endActiveCallForRemoteHangup(room)')).toBeLessThan(hangup.indexOf('stopForegroundService'));
});

describe('a late copy of "the call ended"', () => {
  const nav = require('../src/services/incomingCall/navigateIncomingCall');
  it('does not end the call started after it', () => {
    nav.noteCallInvite('late_1', 2000);
    expect(nav.isStaleCallEnd('late_1', 1500)).toBe(true);
    expect(nav.isStaleCallEnd('late_1', 2500)).toBe(false);
  });
  it('does not end the call this phone started itself', () => {
    expect(nav.isStaleCallEnd('late_2', 1000)).toBe(false);
    nav.noteCallEnd('late_2', 1000);
    expect(nav.isStaleCallEnd('late_2', 1000)).toBe(true);
    expect(nav.isStaleCallEnd('late_2', 1001)).toBe(false);
  });
  it('without a server time, always counts', () => {
    expect(nav.isStaleCallEnd('late_1', undefined)).toBe(false);
  });
  it('closes only the older iPhone ring', () => {
    const { noteVoipPush, takeRingingForRoom } = require('../src/services/incomingCall/voipCalls');
    noteVoipPush('old', call(1000, 'late_3'));
    noteVoipPush('new', call(2000, 'late_3'));
    expect(takeRingingForRoom('late_3', 1500)).toEqual(['old']);
    expect(takeRingingForRoom('late_3')).toEqual(['new']);
  });
});

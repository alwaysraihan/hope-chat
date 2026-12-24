jest.mock('@react-navigation/native', () => ({ StackActions: {} }));
jest.mock('../src/services/livekit/activeCallRegistry', () => ({ getActiveCall: () => null }));
jest.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => false } }));

import { RING_DEVICE_ID, readCallHandled } from '../src/services/incomingCall/payload';
import {
  isCallCancelled,
  markCallCancelled,
  markCallHandledElsewhere,
  wasCallHandledElsewhere,
} from '../src/services/incomingCall/navigateIncomingCall';
import { notifyCallHandledHere } from '../src/services/invitePeerToHopeChatCall';

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('the phone that answered ignores its own signal, the others do not', () => {
  const data = { type: 'call_cancelled', liveKitRoom: 'r', handledElsewhere: 'answered', handledByDevice: RING_DEVICE_ID };
  expect(readCallHandled(data)).toEqual({ outcome: 'answered', byThisDevice: true });
  expect(readCallHandled({ ...data, handledByDevice: 'other' })).toEqual({ outcome: 'answered', byThisDevice: false });
});

test('an ordinary hangup is not mistaken for "answered elsewhere"', () => {
  expect(readCallHandled({ type: 'call_cancelled', liveKitRoom: 'r' })).toBeNull();
});

test('a ring taken elsewhere stops and is not missed; the next call in the same room still rings', () => {
  const at = Date.now();
  markCallHandledElsewhere('a-room-b', at);
  expect(isCallCancelled('a-room-b', at - 4000)).toBe(true);
  expect(wasCallHandledElsewhere('a-room-b', at - 4000)).toBe(true);
  expect(isCallCancelled('a-room-b', at + 1000)).toBe(false);
  expect(wasCallHandledElsewhere('a-room-b', at + 1000)).toBe(false);
});

test('a real missed call stays a missed call', () => {
  markCallCancelled('c-room-d', Date.now());
  expect(wasCallHandledElsewhere('c-room-d', Date.now() - 1000)).toBe(false);
});

test('answering tells the server which device took the call', async () => {
  const f = jest.fn(async () => ({ ok: true }));
  (globalThis as unknown as { fetch: unknown }).fetch = f;
  await notifyCallHandledHere({ token: 't', liveKitRoom: 'r', outcome: 'answered' });
  const [url, init] = f.mock.calls[0] as unknown as [string, { body: string }];
  expect(url).toContain('/api/v1/chats/hopechat-call-handled');
  expect(JSON.parse(init.body)).toMatchObject({ liveKitRoom: 'r', outcome: 'answered', deviceId: RING_DEVICE_ID });
});

const order: string[] = [];
jest.mock('@livekit/react-native', () => ({
  AndroidAudioTypePresets: { communication: {} },
  setupIOSAudioManagement: jest.fn(),
  AudioSession: {
    configureAudio: async () => void order.push('configure'),
    setAppleAudioConfiguration: async (c: { audioCategory?: string }) => void order.push(`mode:${c.audioCategory}`),
    startAudioSession: async () => void order.push('start'),
    stopAudioSession: async () => undefined,
    selectAudioOutput: async () => undefined,
    getAudioOutputs: async () => [],
  },
}));
jest.mock('react-native-callkeep', () => ({ __esModule: true, default: { getAudioRoutes: async () => [], setAudioRoute: async () => undefined } }));
jest.mock('@react-navigation/native', () => ({ StackActions: {} }));
jest.mock('../src/services/livekit/activeCallRegistry', () => ({ getActiveCall: () => null }));
jest.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => false } }));

import { acquireCallAudio, releaseCallAudio } from '../src/components/call/callAudioSession';
import { isCallCancelled, markCallCancelled } from '../src/services/incomingCall/navigateIncomingCall';

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('a call made right after a cancel is a new call; an older copy of the cancelled one is not', () => {
  const room = 'a-room-b';
  const cancelledAt = Date.now();
  markCallCancelled(room, cancelledAt);
  expect(isCallCancelled(room, cancelledAt + 1500)).toBe(false);
  expect(isCallCancelled(room, cancelledAt - 3000)).toBe(true);
});

test('call mode is set before the audio session is switched on, or the answering phone has no microphone', async () => {
  await acquireCallAudio('audio');
  releaseCallAudio();
  expect(order.indexOf('mode:playAndRecord')).toBeGreaterThan(-1);
  expect(order.indexOf('mode:playAndRecord')).toBeLessThan(order.indexOf('start'));
});

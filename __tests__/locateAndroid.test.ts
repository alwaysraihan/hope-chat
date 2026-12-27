let mockGranted = false;
let mockDialogMs = 0;
let mockWatch: { ok: (p: any) => void; fail: (e: any) => void; opts: any }[] = [];
const mockClear = jest.fn();
const mockRequest = jest.fn();
const mockConfig = jest.fn();

jest.mock('react-native', () => ({ Platform: { OS: 'android' }, Linking: {} }));
jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: () => undefined, set: () => {} }) }));
jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    setRNConfiguration: (c: any) => mockConfig(c),
    watchPosition: (ok: any, fail: any, opts: any) => { mockWatch.push({ ok, fail, opts }); return mockWatch.length; },
    clearWatch: (id: number) => mockClear(id),
  },
}));
jest.mock('react-native-permissions', () => {
  const answer = (v: string) => ({ fine: v, coarse: v });
  return {
    PERMISSIONS: { ANDROID: { ACCESS_FINE_LOCATION: 'fine', ACCESS_COARSE_LOCATION: 'coarse' } },
    RESULTS: { GRANTED: 'granted', BLOCKED: 'blocked', DENIED: 'denied' },
    checkMultiple: async () => answer(mockGranted ? 'granted' : 'denied'),
    requestMultiple: async () => {
      mockRequest();
      jest.setSystemTime(Date.now() + mockDialogMs);
      return answer(mockGranted ? 'granted' : 'blocked');
    },
  };
});

import { followPosition, locate } from '../src/services/location/locate';

const at = (lat: number) => ({ coords: { latitude: lat, longitude: 90, accuracy: 20 } });
const flush = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => {
  jest.useFakeTimers();
  mockGranted = true;
  mockDialogMs = 0;
  mockWatch = [];
  mockClear.mockClear();
  mockRequest.mockClear();
});
afterEach(() => jest.useRealTimers());

it('answers with the first position, through Google\'s provider, and stops', async () => {
  const r = locate();
  await flush();
  expect(mockConfig).toHaveBeenCalledWith(expect.objectContaining({ locationProvider: 'playServices' }));
  mockWatch[0]!.fail({ code: 2, message: 'Location not available (FusedLocationProvider).' }); // normal for a moment
  mockWatch[0]!.ok(at(23));
  await expect(r).resolves.toEqual({ ok: true, coords: { lat: 23, lng: 90, accuracy: 20 } });
  expect(mockClear).toHaveBeenCalledWith(1);
});

it('says at once when location is switched off', async () => {
  const r = locate();
  await flush();
  mockWatch[0]!.fail({ code: 2, message: 'Location not available (FusedLocationProvider/settings).' });
  await expect(r).resolves.toEqual({ ok: false, reason: 'off' });
});

it('tries network positioning after a while, then gives up', async () => {
  const r = locate();
  await jest.advanceTimersByTimeAsync(6_000);
  expect(mockWatch[1]!.opts.enableHighAccuracy).toBe(false);
  await jest.advanceTimersByTimeAsync(9_000);
  await expect(r).resolves.toEqual({ ok: false, reason: 'timeout' });
});

it('calls it blocked only when Android showed no dialog', async () => {
  mockGranted = false;
  mockDialogMs = 1_500;
  await expect(locate()).resolves.toEqual({ ok: false, reason: 'denied' });
  mockDialogMs = 20;
  await expect(locate()).resolves.toEqual({ ok: false, reason: 'blocked' });
});

it('never opens the dialog when only looking', async () => {
  mockGranted = false;
  await expect(locate(false)).resolves.toEqual({ ok: false, reason: 'denied' });
  expect(mockRequest).not.toHaveBeenCalled();
});

it('shares one observer, and a second follower gets the known position', async () => {
  const a = jest.fn();
  const b = jest.fn();
  const stopA = followPosition(a);
  mockWatch[0]!.ok(at(24));
  const stopB = followPosition(b);
  await flush();
  expect(mockWatch).toHaveLength(1);
  expect(b).toHaveBeenCalledWith(expect.objectContaining({ lat: 24 }));
  stopA();
  expect(mockClear).not.toHaveBeenCalled();
  stopB();
  expect(mockClear).toHaveBeenCalledTimes(1);
});

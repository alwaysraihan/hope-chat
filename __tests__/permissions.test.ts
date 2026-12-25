const mockCheck = jest.fn();
const mockRequest = jest.fn();
const mockAlert = jest.fn();
const mockToast = jest.fn();
const mockOpen = jest.fn(() => Promise.resolve());
const mockPlatform = { OS: 'ios', select: (o: any) => o[mockPlatform.OS] };

jest.mock('react-native', () => ({ Platform: mockPlatform, Linking: { openSettings: mockOpen } }));
jest.mock('react-native-permissions', () => ({
  check: (p: string) => mockCheck(p),
  request: (p: string) => mockRequest(p),
  PERMISSIONS: { IOS: { CAMERA: 'cam', MICROPHONE: 'mic', PHOTO_LIBRARY_ADD_ONLY: 'add' }, ANDROID: { CAMERA: 'cam', RECORD_AUDIO: 'mic' } },
  RESULTS: { GRANTED: 'granted', DENIED: 'denied', BLOCKED: 'blocked', LIMITED: 'limited', UNAVAILABLE: 'unavailable' },
}));
jest.mock('../src/components/AppDialog', () => ({ Dialog: { alert: (...a: any[]) => mockAlert(...a) } }));
jest.mock('../src/components/Toast', () => ({ Toast: { error: (...a: any[]) => mockToast(...a) } }));
jest.mock('../src/services/chatPrefs', () => ({ getAppLanguage: () => 'en' }));

const load = (os: 'ios' | 'android') => {
  mockPlatform.OS = os;
  let m: typeof import('../src/utils/permissions');
  jest.isolateModules(() => { m = require('../src/utils/permissions'); });
  return m!;
};
beforeEach(() => jest.clearAllMocks());

test('iPhone: the first refusal is left alone, the next tap offers Settings', async () => {
  const { checkCameraPermission } = load('ios');
  mockCheck.mockResolvedValueOnce('denied'); mockRequest.mockResolvedValueOnce('blocked');
  expect(await checkCameraPermission()).toBe(false);
  expect(mockAlert).not.toHaveBeenCalled();
  mockCheck.mockResolvedValueOnce('blocked');
  expect(await checkCameraPermission()).toBe(false);
  expect(mockAlert.mock.calls[0][0]).toBe('Allow camera');
  mockAlert.mock.calls[0][2][1].onPress();
  expect(mockOpen).toHaveBeenCalled();
});

test('Android: check never says "blocked", so the second refusal is what offers Settings', async () => {
  const { checkCameraPermission, checkMicrophonePermission } = load('android');
  mockCheck.mockResolvedValue('denied');
  mockRequest.mockResolvedValueOnce('denied').mockResolvedValueOnce('blocked').mockResolvedValueOnce('blocked');
  expect(await checkCameraPermission()).toBe(false);
  expect(mockAlert).not.toHaveBeenCalled();
  expect(await checkCameraPermission()).toBe(false);
  expect(mockAlert).toHaveBeenCalledTimes(1);
  expect(await checkMicrophonePermission()).toBe(false);
  expect(mockAlert.mock.calls[1][0]).toBe('Allow microphone');
});

test('allowed goes straight on; no camera at all is said by the picker', async () => {
  const { checkCameraPermission, reportPickerError } = load('ios');
  mockCheck.mockResolvedValueOnce('granted');
  expect(await checkCameraPermission()).toBe(true);
  expect(mockRequest).not.toHaveBeenCalled();
  mockCheck.mockResolvedValueOnce('unavailable');
  expect(await checkCameraPermission()).toBe(true);
  expect(reportPickerError('camera', { errorCode: 'camera_unavailable' })).toBe(true);
  expect(mockToast).toHaveBeenCalledWith('This device has no camera.');
  expect(reportPickerError('photos', {})).toBe(false);
  expect(reportPickerError('photos', { errorCode: 'permission' })).toBe(true);
  expect(mockAlert.mock.calls[0][0]).toBe('Allow photos');
});

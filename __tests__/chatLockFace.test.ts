/** Android: chat locks take the phone's own face or fingerprint window, hidden chats never do. */
const mockPhone = { isAvailable: jest.fn(async () => true), authenticate: jest.fn(async () => true) };
const mockTokens = new Map<string, string>();
let mockStrong: string | null = null;
jest.mock('react-native', () => ({ Platform: { OS: 'android' }, NativeModules: { get HopeChatBiometric() { return mockPhone; } } }));
jest.mock('react-native-mmkv', () => {
  const data = new Map<string, any>();
  return { createMMKV: () => ({ getString: (k: string) => data.get(k), getNumber: (k: string) => data.get(k), getBoolean: (k: string) => data.get(k), set: (k: string, v: any) => void data.set(k, v), remove: (k: string) => void data.delete(k), contains: (k: string) => data.has(k), getAllKeys: () => [...data.keys()] }) };
});
jest.mock('react-native-keychain', () => ({
  BIOMETRY_TYPE: { FACE_ID: 'FaceID', FACE: 'Face', TOUCH_ID: 'TouchID', FINGERPRINT: 'Fingerprint' },
  ACCESS_CONTROL: { BIOMETRY_ANY: 'any' }, ACCESSIBLE: { WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: 'p', WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'u' },
  getSupportedBiometryType: async () => mockStrong,
  setGenericPassword: async (_u: string, p: string, o: any) => { mockTokens.set(o.service, p); return {}; },
  getGenericPassword: async (o: any) => (mockTokens.has(o.service) ? { password: mockTokens.get(o.service) } : false),
  resetGenericPassword: async (o: any) => mockTokens.delete(o.service),
}));

import { HIDDEN_BIO_KEY, authenticateBiometric, chatBiometryKind, disableBiometric, enableBiometric } from '../src/services/v2/chatLock';

beforeEach(() => {
  mockStrong = null;
  mockTokens.clear();
  mockPhone.isAvailable.mockResolvedValue(true);
  mockPhone.authenticate.mockReset().mockResolvedValue(true);
});

test('camera face unlock opens a locked chat, and only on a match', async () => {
  expect(await chatBiometryKind()).toBe('phone');
  expect(await enableBiometric('v2:1')).toBe(true);
  expect((await authenticateBiometric('v2:1', 'Unlock')).ok).toBe(true);
  mockPhone.authenticate.mockResolvedValue(false);
  expect((await authenticateBiometric('v2:1', 'Unlock')).ok).toBe(false);
});

test('a cancelled first try leaves it off, and turning it off stops the window', async () => {
  mockPhone.authenticate.mockResolvedValue(false);
  expect(await enableBiometric('v2:2')).toBe(false);
  mockPhone.authenticate.mockResolvedValue(true);
  expect((await authenticateBiometric('v2:2', 'Unlock')).ok).toBe(false);
  await enableBiometric('v2:2');
  await disableBiometric('v2:2');
  expect((await authenticateBiometric('v2:2', 'Unlock')).ok).toBe(false);
});

test('hidden chats never accept it', async () => {
  expect(await enableBiometric(HIDDEN_BIO_KEY)).toBe(false);
  mockStrong = 'Fingerprint';
  expect(await enableBiometric(HIDDEN_BIO_KEY)).toBe(true);
  expect((await authenticateBiometric(HIDDEN_BIO_KEY, 'Show')).ok).toBe(true);
  expect(mockPhone.authenticate).not.toHaveBeenCalled();
});

test('a fingerprint lock made before this keeps working', async () => {
  mockStrong = 'Fingerprint';
  mockPhone.isAvailable.mockResolvedValue(false);
  expect(await enableBiometric('v2:3')).toBe(true);
  mockPhone.isAvailable.mockResolvedValue(true);
  expect((await authenticateBiometric('v2:3', 'Unlock')).ok).toBe(true);
  expect(mockPhone.authenticate).not.toHaveBeenCalled();
});

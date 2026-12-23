jest.mock('@baronha/react-native-photo-editor', () => ({ open: jest.fn() }));
jest.mock('react-native-image-crop-picker', () => ({ openCropper: jest.fn() }));
const mockShowEditor = jest.fn();
jest.mock('react-native-video-trim', () => ({
  __esModule: true,
  default: { onFinishTrimming: jest.fn(), onCancelTrimming: jest.fn(), onCancel: jest.fn(), onError: jest.fn() },
  showEditor: (...a: unknown[]) => mockShowEditor(...a),
  cleanFiles: jest.fn(() => Promise.resolve()),
}));
import { NativeModules, Platform } from 'react-native';
import { canTrimVideo, trimVideo } from '../src/services/media/mediaEdit';

const setOS = (os: 'ios' | 'android') => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const originalOS = Platform.OS;

afterEach(() => {
  setOS(originalOS as 'ios' | 'android');
  delete NativeModules.HopeChatVideoTrimSupport;
  mockShowEditor.mockReset();
});

describe('canTrimVideo', () => {
  it('is false on Android when FFmpeg has no library for this CPU (32-bit x86)', () => {
    setOS('android');
    NativeModules.HopeChatVideoTrimSupport = { ffmpegAvailable: false };
    expect(canTrimVideo()).toBe(false);
  });
  it('is true where FFmpeg loads (ARM, x86_64) and on an older native build without the check', () => {
    setOS('android');
    NativeModules.HopeChatVideoTrimSupport = { ffmpegAvailable: true };
    expect(canTrimVideo()).toBe(true);
    delete NativeModules.HopeChatVideoTrimSupport;
    expect(canTrimVideo()).toBe(true);
  });
  it('is always true on iOS', () => {
    setOS('ios');
    NativeModules.HopeChatVideoTrimSupport = { ffmpegAvailable: false };
    expect(canTrimVideo()).toBe(true);
  });
});

describe('trimVideo', () => {
  it('refuses instead of opening a trimmer that would close the app', async () => {
    setOS('android');
    NativeModules.HopeChatVideoTrimSupport = { ffmpegAvailable: false };
    await expect(trimVideo('/tmp/a.mp4')).rejects.toThrow(/not available/);
    expect(mockShowEditor).not.toHaveBeenCalled();
  });
});

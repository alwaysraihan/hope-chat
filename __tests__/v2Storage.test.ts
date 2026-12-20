jest.mock('react-native-fs', () => ({ CachesDirectoryPath: '/c', readDir: jest.fn(), unlink: jest.fn() }));
jest.mock('@d11/react-native-fast-image', () => ({ __esModule: true, default: { clearDiskCache: jest.fn(() => Promise.resolve()) } }));
import { classifyFile, formatBytes } from '../src/services/v2/storage';

describe('v2 storage helpers', () => {
  it('classifies files', () => {
    expect(classifyFile('voice_123.m4a')).toBe('voice');
    expect(classifyFile('photo.JPG')).toBe('media');
    expect(classifyFile('report_1734400000000.pdf')).toBe('files');
    expect(classifyFile('some-library.db')).toBeNull();
  });
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2 MB');
    expect(formatBytes(1.5 * 1024 * 1024 * 1024)).toBe('1.5 GB');
  });
});

jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    pathForGroup: jest.fn(async () => '/group'),
    writeFile: jest.fn(async () => undefined),
    exists: jest.fn(async () => true),
    unlink: jest.fn(async () => undefined),
  },
}));

import RNFS from 'react-native-fs';
import { Platform } from 'react-native';
import {
  NSE_APP_GROUP,
  NSE_SHARED_FILE,
  syncNotificationSharedStore,
  syncNotificationPreviews,
} from '../src/services/notifications/notificationShared';

const mockFs = RNFS as jest.Mocked<typeof RNFS>;

describe('notification extension shared store', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'ios';
  });

  it('writes only {v:1,userId,previews} into the app group container (previews off by default)', async () => {
    await syncNotificationSharedStore(' u-42 ');
    expect(mockFs.pathForGroup).toHaveBeenCalledWith(NSE_APP_GROUP);
    expect(mockFs.writeFile).toHaveBeenCalledWith(
      `/group/${NSE_SHARED_FILE}`,
      '{"v":1,"userId":"u-42","previews":false,"muted":[]}',
      'utf8',
    );
  });

  it('carries the previews setting, and a later toggle rewrites it', async () => {
    await syncNotificationSharedStore('u-42', true);
    expect(mockFs.writeFile).toHaveBeenLastCalledWith(
      `/group/${NSE_SHARED_FILE}`,
      '{"v":1,"userId":"u-42","previews":true,"muted":[]}',
      'utf8',
    );
    await syncNotificationPreviews(false);
    expect(mockFs.writeFile).toHaveBeenLastCalledWith(
      `/group/${NSE_SHARED_FILE}`,
      '{"v":1,"userId":"u-42","previews":false,"muted":[]}',
      'utf8',
    );
  });

  it('removes the file on logout', async () => {
    await syncNotificationSharedStore('');
    expect(mockFs.unlink).toHaveBeenCalledWith(`/group/${NSE_SHARED_FILE}`);
    expect(mockFs.writeFile).not.toHaveBeenCalled();
  });

  it('a sign-in right after a sign-out keeps its file', async () => {
    const calls: string[] = [];
    (mockFs.unlink as jest.Mock).mockImplementationOnce(async () => {
      await new Promise(r => setTimeout(r, 10));
      calls.push('unlink');
    });
    (mockFs.writeFile as jest.Mock).mockImplementation(async () => void calls.push('write'));
    const out = syncNotificationSharedStore('');
    await Promise.resolve();
    await Promise.all([out, syncNotificationSharedStore('u-1', true)]);
    expect(calls[calls.length - 1]).toBe('write');
  });

  it('does nothing on android and never throws', async () => {
    Platform.OS = 'android';
    await syncNotificationSharedStore('u');
    expect(mockFs.writeFile).not.toHaveBeenCalled();
    Platform.OS = 'ios';
    (mockFs.pathForGroup as jest.Mock).mockRejectedValueOnce(new Error('x'));
    await expect(syncNotificationSharedStore('u')).resolves.toBeUndefined();
  });
});

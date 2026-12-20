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
} from '../src/services/notifications/notificationShared';

const mockFs = RNFS as jest.Mocked<typeof RNFS>;

describe('notification extension shared store', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'ios';
  });

  it('writes only {v:1,userId} into the app group container', async () => {
    await syncNotificationSharedStore(' u-42 ');
    expect(mockFs.pathForGroup).toHaveBeenCalledWith(NSE_APP_GROUP);
    expect(mockFs.writeFile).toHaveBeenCalledWith(
      `/group/${NSE_SHARED_FILE}`,
      '{"v":1,"userId":"u-42"}',
      'utf8',
    );
  });

  it('removes the file on logout', async () => {
    await syncNotificationSharedStore('');
    expect(mockFs.unlink).toHaveBeenCalledWith(`/group/${NSE_SHARED_FILE}`);
    expect(mockFs.writeFile).not.toHaveBeenCalled();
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

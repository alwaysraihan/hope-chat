jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const m = new Map();
    return {
      getString: (k: string) => m.get(k),
      getBoolean: (k: string) => m.get(k),
      set: (k: string, v: unknown) => m.set(k, v),
      remove: (k: string) => m.delete(k),
    };
  },
}));
jest.mock('../src/services/appConfig', () => ({}));
jest.mock('../src/services/notifications/notificationShared', () => ({ syncNotificationSharedStore: () => undefined }));
import { clearAutoLoginAck, getOwnAccount, isAutoLoginAcked, markAutoLoginAcked, setOwnAccount } from '../src/services/chatPrefs';

// An account chosen in HopeChat must survive until the person logs out or follows Hopenity again.
describe('the account chosen in HopeChat', () => {
  beforeEach(clearAutoLoginAck);

  it('is remembered, and ignores a login without a real id', () => {
    setOwnAccount('me');
    expect(getOwnAccount()).toBe('');
    setOwnAccount('u2');
    expect(getOwnAccount()).toBe('u2');
  });

  it('ends when they continue with the Hopenity account', () => {
    setOwnAccount('u2');
    markAutoLoginAcked();
    expect(getOwnAccount()).toBe('');
    expect(isAutoLoginAcked()).toBe(true);
  });

  it('ends at logout', () => {
    setOwnAccount('u2');
    clearAutoLoginAck();
    expect(getOwnAccount()).toBe('');
  });
});

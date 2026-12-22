jest.mock('react-native-fs', () => ({}));
jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    displayNotification: jest.fn(), createChannel: jest.fn(), deleteChannel: jest.fn(),
    getDisplayedNotifications: jest.fn(async () => []), cancelNotification: jest.fn(),
  },
  AndroidImportance: {}, AndroidStyle: {}, AndroidGroupAlertBehavior: {},
}));
jest.mock('../../../redux/store', () => ({ store: { getState: () => ({ auth: {} }), dispatch: jest.fn() } }));
jest.mock('../../../redux/features/auth/authSlice', () => ({ setHopenitySession: jest.fn() }));
jest.mock('../../hopenitySharedAuth', () => ({ readPersistedHopenityUser: () => null }));
jest.mock('../../hopenitySessionNormalize', () => ({ normalizeHopenityPersistedBlob: () => null }));
jest.mock('../../chatPrefs', () => ({ getAppLanguage: () => 'en', getMutedConversationIds: () => [] }));
jest.mock('../../userSettingsService', () => ({}));
jest.mock('../../offlineCache', () => ({}));
jest.mock('../../chatService', () => ({}));
jest.mock('../../e2ee/sealForChat', () => ({}));
jest.mock('../../e2ee/sessionStore', () => ({}));
jest.mock('../../disappearing', () => ({ readableTimerText: (t: string) => t }));
jest.mock('../decryptNotificationBody', () => ({ decryptNotificationBody: () => null }));
jest.mock('../../chatMessagePreview', () => ({ hopenityPostIdFromContent: () => null }));
jest.mock('../../v2/notifPrefs', () => ({ getLockScreenPreviews: () => true, PRIVATE_PREVIEW_TEXT: 'New message' }));
import notifee from '@notifee/react-native';

import { displayMessagingNotification } from '../messageNotification';
import { canReplyFromNotification, isPrivateNotification } from '../notificationReply';
import { isChatHidden, isChatLocked } from '../../v2/chatLock';

jest.mock('../../v2/chatLock', () => ({
  isChatLocked: jest.fn((k: string) => k === 'v1:5' || k === '5'),
  isChatHidden: jest.fn(() => false),
}));

const data = (over: Record<string, string> = {}) => ({
  type: 'MESSAGE', chatId: '5', chat_scope: 'v1', sender_name: 'Asha', body: 'see you', sender_image: 'https://x/a.jpg', ...over,
});

it('knows which pushes must stay private', () => {
  expect(isPrivateNotification(data())).toBe(true);
  expect(isPrivateNotification(data({ chat_scope: 'v2' }))).toBe(false);
  expect(isPrivateNotification(data({ chatId: '6', redacted: 'true' }))).toBe(true);
  expect(isPrivateNotification(data({ type: 'CALL' }))).toBe(false);
  expect(isChatLocked).toHaveBeenCalled();
  expect(isChatHidden).toHaveBeenCalled();
  expect(canReplyFromNotification(data())).toBe(false);
});

it('shows no sender, text, photo or actions', async () => {
  const show = jest.spyOn(notifee, 'displayNotification');
  await displayMessagingNotification(data());
  const sent = show.mock.calls[0]![0] as any;
  expect(sent).toMatchObject({ title: 'HopeChat', body: 'New message' });
  expect(JSON.stringify(sent)).not.toMatch(/Asha|see you|a\.jpg/);
  expect(sent.android.actions).toBeUndefined();
  expect(sent.ios.categoryId).toBeUndefined();
});

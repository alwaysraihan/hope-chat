jest.mock('react-native-fs', () => ({}));
jest.mock('@notifee/react-native', () => ({ __esModule: true, default: {}, AndroidImportance: {}, AndroidStyle: {} }));
jest.mock('../../disappearing', () => ({ readableTimerText: (t: string) => t }));
jest.mock('../notificationReply', () => ({}));
jest.mock('../decryptNotificationBody', () => ({ decryptNotificationBody: () => null }));
jest.mock('../../chatMessagePreview', () => ({ hopenityPostIdFromContent: () => null }));
jest.mock('../../v2/notifPrefs', () => ({ getLockScreenPreviews: () => true, PRIVATE_PREVIEW_TEXT: 'New message' }));

import { serverPreviewText } from '../messageNotification';

describe('serverPreviewText (banner when the device cannot decrypt)', () => {
  it('an encrypted message never shows the server text', () => {
    expect(serverPreviewText({ cipher: 'HC2:abc', body: 'server words' })).toBe('New message');
    expect(serverPreviewText({ cipher: 'HC1:abc', message_preview: '🔒 New message' })).toBe('New message');
  });
  it('never shows an envelope', () => {
    expect(serverPreviewText({ body: 'HCG2:eyJ9' })).toBe('New message');
  });
  it('a never-encrypted chat shows the server preview', () => {
    expect(serverPreviewText({ body: 'hello' })).toBe('hello');
    expect(serverPreviewText({})).toBe('You have a new message');
  });
});

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: { HopeChatConversation: { show: jest.fn(async () => true), forget: jest.fn(async () => undefined) } },
}));
import { NativeModules } from 'react-native';
import { forgetConversation, showAsConversation } from '../conversationStyle';

const mockShow = NativeModules.HopeChatConversation.show as jest.Mock;

describe('photo-first notifications', () => {
  it('ties the notification to its chat', async () => {
    await showAsConversation('msg_7', '7', 'Asha');
    expect(mockShow).toHaveBeenCalledWith('msg_7', '7', 'Asha');
    await showAsConversation('msg_1', '', 'Asha');
    expect(mockShow).toHaveBeenCalledTimes(1);
  });
  it('never fails the notification', async () => {
    mockShow.mockRejectedValueOnce(new Error('x'));
    await expect(showAsConversation('msg_7', '7', 'Asha')).resolves.toBeUndefined();
    delete NativeModules.HopeChatConversation;
    await expect(showAsConversation('msg_7', '7', 'Asha')).resolves.toBeUndefined();
    await expect(forgetConversation()).resolves.toBeUndefined();
  });
});

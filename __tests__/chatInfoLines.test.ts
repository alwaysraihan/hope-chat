const mockCache = jest.fn();
jest.mock('../src/services/e2ee/sessionStore', () => ({ cachePlaintext: (...a: any[]) => mockCache(...a) }));
jest.mock('../src/services/e2ee/sealForChat', () => ({ sealTextForChat: jest.fn(async ({ plain }: { plain: string }) => `sealed:${plain}`) }));
jest.mock('../src/services/chatService', () => ({ sendHopenityChatMessageResult: jest.fn(async () => ({ message: { id: 1 } })) }));

import { chatInfoLine, nicknameLineText, sendChatInfoLine, themeLineText, wallpaperLineText } from '../src/services/chatInfoLines';
import { sendHopenityChatMessageResult } from '../src/services/chatService';

describe('chat info lines', () => {
  it('names the theme for both sides', () => {
    const t = themeLineText('Falgun');
    expect(chatInfoLine(t, true)).toBe('You changed the theme to Falgun');
    expect(chatInfoLine(t, false, 'Raihan')).toBe('Raihan changed the theme to Falgun');
    expect(chatInfoLine(t, false, 'Raihan', 'bn')).toContain('থিম');
  });
  it('says whose nickname changed, from each side', () => {
    const t = nicknameLineText('peer', ' Boss  man ');
    expect(chatInfoLine(t, true)).toBe('You set their nickname to Boss man');
    expect(chatInfoLine(t, false, 'Raihan')).toBe('Raihan set your nickname to Boss man');
    expect(chatInfoLine(nicknameLineText('me', 'R'), false, 'Raihan')).toBe('Raihan set their own nickname to R');
    expect(chatInfoLine(nicknameLineText('peer', ''), false, 'Raihan')).toBe('Raihan removed your nickname');
    expect(chatInfoLine(nicknameLineText({ name: 'Sadia' }, 'S'), true)).toBe('You set the nickname for Sadia to S');
  });
  it('names the wallpaper, or says it was removed', () => {
    expect(chatInfoLine(wallpaperLineText('Hoppi'), true)).toBe('You changed the wallpaper to Hoppi');
    expect(chatInfoLine(wallpaperLineText(null), false, 'Raihan')).toBe('Raihan removed the wallpaper');
    expect(chatInfoLine(wallpaperLineText('Hoppi'), false, 'Raihan', 'bn')).toContain('ওয়ালপেপার');
  });
  it('leaves typed text and timer messages alone', () => {
    expect(chatInfoLine('🎨 Changed the theme to Falgun', true)).toBeNull();
    expect(chatInfoLine('\u2063⏱ Disappearing messages: off [0]', true)).toBeNull();
    expect(chatInfoLine(undefined, true)).toBeNull();
  });
  it('sends to the right kind of chat, and not without a known person', async () => {
    const send = sendHopenityChatMessageResult as jest.Mock;
    expect(await sendChatInfoLine({ id: '5', isV1Chat: true, peerUserId: '2' }, 'x', 't', '1')).toBe(true);
    expect(send).toHaveBeenLastCalledWith('5', 'sealed:x', 't', null, false);
    // The sender cannot open its own sealed line, so it keeps a copy.
    expect(mockCache).toHaveBeenLastCalledWith('1', 'x', { chat: '5' });
    expect(await sendChatInfoLine({ id: '6', isGroup: true }, 'x', 't', '1')).toBe(true);
    expect(send).toHaveBeenLastCalledWith('6', 'sealed:x', 't', null, true);
    expect(await sendChatInfoLine({ id: '7' }, 'x', 't', '1')).toBe(false);
  });
});

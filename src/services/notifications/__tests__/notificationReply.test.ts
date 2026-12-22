/* eslint-disable @typescript-eslint/no-explicit-any */
const mockState: any = { auth: { token: 'tok', profile: { userId: '10' } } };
jest.mock('../../../redux/store', () => ({
  store: { getState: () => mockState, dispatch: jest.fn() },
}));
jest.mock('../../../redux/features/auth/authSlice', () => ({ setHopenitySession: jest.fn() }));
jest.mock('../../hopenitySharedAuth', () => ({ readPersistedHopenityUser: () => null }));
jest.mock('../../hopenitySessionNormalize', () => ({ normalizeHopenityPersistedBlob: () => null }));
const mockSetMuted = jest.fn();
const mockPatchMute = jest.fn();
jest.mock('../../chatPrefs', () => ({
  isAutoLoginAcked: () => true,
  getAppLanguage: () => 'en',
  setMutedConversation: (...a: any[]) => mockSetMuted(...a),
}));
jest.mock('../../userSettingsService', () => ({
  patchConversationMute: (...a: any[]) => mockPatchMute(...a),
}));
const mockDirectory: any[] = [];
jest.mock('../../offlineCache', () => ({ readChatDirectoryCache: () => mockDirectory }));
const mockSend = jest.fn();
const mockRead = jest.fn();
jest.mock('../../chatService', () => ({
  sendHopenityChatMessageResult: (...a: any[]) => mockSend(...a),
  markHopenityChatRead: (...a: any[]) => mockRead(...a),
}));
const mockSeal = jest.fn();
jest.mock('../../e2ee/sealForChat', () => ({ sealTextForChat: (a: any) => mockSeal(a) }));
jest.mock('../../e2ee/sessionStore', () => ({ cachePlaintext: jest.fn() }));
const mockLocked = new Set<string>();
jest.mock('../../v2/chatLock', () => ({
  isChatLocked: (id: string) => mockLocked.has(id),
  isChatHidden: () => false,
}));
const mockClear = jest.fn();
const mockFail = jest.fn();
jest.mock('../messageNotification', () => ({
  clearChatNotification: (...a: any[]) => mockClear(...a),
  showReplyFailure: (...a: any[]) => mockFail(...a),
}));

import {
  canReplyFromNotification,
  handleMessageNotificationAction,
  MARK_READ_ACTION_ID,
  MUTE_ACTION_ID,
  REPLY_ACTION_ID,
  resolveReplyTarget,
  sendNotificationReply,
} from '../notificationReply';

const dm = (extra: Record<string, string> = {}) => ({
  type: 'MESSAGE',
  chatId: '55',
  senderId: '20',
  sender_name: 'Peer',
  ...extra,
});

beforeEach(() => {
  mockDirectory.length = 0;
  mockLocked.clear();
  mockSend.mockReset();
  mockRead.mockReset().mockResolvedValue(true);
  mockSeal.mockReset().mockResolvedValue('HC1:sealed');
  mockClear.mockReset();
  mockFail.mockReset();
  mockSetMuted.mockReset();
  mockPatchMute.mockReset().mockResolvedValue(true);
  mockState.auth = { token: 'tok', profile: { userId: '10' } };
});

describe('resolveReplyTarget', () => {
  it('groups always go to v2 without a peer', () => {
    expect(resolveReplyTarget({ type: 'MESSAGE', chatId: '7', is_group: 'true' }, null)).toEqual({
      chatId: '7',
      isGroup: true,
      useV2: true,
      peerUserId: null,
      pageId: null,
    });
  });

  it('uses chat_scope from the push when present', () => {
    expect(resolveReplyTarget(dm({ chat_scope: 'v1' }), null)?.useV2).toBe(false);
    expect(resolveReplyTarget(dm({ chat_scope: 'v2' }), null)?.useV2).toBe(true);
  });

  it('falls back to the cached chat row matching id and sender', () => {
    const rows = [
      { id: '55', isV1Chat: true, peerUserId: '99' }, // colliding id, other person
      { id: '55', isV1Chat: false, peerUserId: '20' },
    ];
    expect(resolveReplyTarget(dm(), rows)?.useV2).toBe(true);
  });

  it('refuses when the generation is unknown or ambiguous', () => {
    expect(resolveReplyTarget(dm(), null)).toBeNull();
    expect(
      resolveReplyTarget(dm(), [
        { id: '55', isV1Chat: true },
        { id: '55', isV1Chat: false },
      ]),
    ).toBeNull();
  });

  it('refuses a DM without a peer, the official account and non-messages', () => {
    expect(resolveReplyTarget({ type: 'MESSAGE', chatId: '55', chat_scope: 'v2' }, null)).toBeNull();
    expect(resolveReplyTarget(dm({ chatId: 'hopechat-official', chat_scope: 'v2' }), null)).toBeNull();
    expect(resolveReplyTarget({ ...dm({ chat_scope: 'v2' }), type: 'DONATION_REQUEST' }, null)).toBeNull();
  });

  it('replies as the page the message was addressed to', () => {
    expect(resolveReplyTarget(dm({ chat_scope: 'v2', target_page_id: '3' }), null)?.pageId).toBe('3');
  });
});

describe('canReplyFromNotification', () => {
  it('is off for a locked chat', () => {
    mockLocked.add('55');
    expect(canReplyFromNotification(dm())).toBe(false);
  });
});

describe('sendNotificationReply', () => {
  it('seals through the shared path, sends, and marks the chat read', async () => {
    mockSend.mockResolvedValue({ message: { id: 900 } });
    const out = await sendNotificationReply(dm({ chat_scope: 'v2' }), '  hello  ');
    expect(out).toEqual({ ok: true });
    expect(mockSeal).toHaveBeenCalledWith(
      expect.objectContaining({ token: 'tok', chatId: '55', isGroup: false, localUserId: '10', peerUserId: '20', plain: 'hello' }),
    );
    expect(mockSend.mock.calls[0][1]).toBe('HC1:sealed'); // never the plaintext
    expect(mockSend.mock.calls[0][4]).toBe(true); // v2 endpoint
    expect(mockRead).toHaveBeenCalledWith('55', 'tok', false, true);
  });

  it('does not send when sealing refuses (no downgrade)', async () => {
    mockSeal.mockResolvedValue(null);
    expect(await sendNotificationReply(dm({ chat_scope: 'v2' }), 'hi')).toEqual({ ok: false, reason: 'seal' });
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('reports a server refusal and a signed-out session', async () => {
    mockSend.mockResolvedValue({ message: null, refusal: { status: 403, message: 'Blocked' } });
    expect(await sendNotificationReply(dm({ chat_scope: 'v2' }), 'hi')).toMatchObject({ ok: false, reason: 'refused' });
    mockState.auth = { token: null, profile: null };
    expect(await sendNotificationReply(dm({ chat_scope: 'v2' }), 'hi')).toMatchObject({ ok: false, reason: 'signed_out' });
  });

  it('does not send into a chat whose generation is unknown', async () => {
    expect(await sendNotificationReply(dm(), 'hi')).toMatchObject({ ok: false, reason: 'unknown_chat' });
    expect(mockSeal).not.toHaveBeenCalled();
  });
});

describe('handleMessageNotificationAction', () => {
  it('reply success clears the notification; failure says so in it', async () => {
    mockSend.mockResolvedValue({ message: { id: 1 } });
    expect(await handleMessageNotificationAction(REPLY_ACTION_ID, dm({ chat_scope: 'v1' }), 'yo')).toBe(true);
    expect(mockClear).toHaveBeenCalledWith('55');
    mockSend.mockResolvedValue({ message: null });
    await handleMessageNotificationAction(REPLY_ACTION_ID, dm({ chat_scope: 'v1' }), 'yo');
    expect(mockFail).toHaveBeenCalledWith(expect.anything(), expect.stringMatching(/^Not sent/));
  });

  it('mark as read marks and clears', async () => {
    await handleMessageNotificationAction(MARK_READ_ACTION_ID, dm({ chat_scope: 'v1' }), undefined);
    expect(mockRead).toHaveBeenCalledWith('55', 'tok', false, false);
    expect(mockClear).toHaveBeenCalledWith('55');
  });

  it('ignores other actions', async () => {
    expect(await handleMessageNotificationAction('accept', dm(), undefined)).toBe(false);
  });
});

describe('Mute from the notification', () => {
  it('mutes a group on the phone and the server, then dismisses', async () => {
    const data = dm({ group_name: 'Trip', is_group: 'true' });
    expect(await handleMessageNotificationAction(MUTE_ACTION_ID, data, undefined)).toBe(true);
    expect(mockSetMuted).toHaveBeenCalledWith('55', true);
    expect(mockPatchMute).toHaveBeenCalledWith('55', true, 'tok', true);
    expect(mockClear).toHaveBeenCalledWith('55');
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('uses the server route of the chat generation', async () => {
    await handleMessageNotificationAction(MUTE_ACTION_ID, dm({ chat_scope: 'v1' }), undefined);
    expect(mockPatchMute).toHaveBeenLastCalledWith('55', true, 'tok', false);
    await handleMessageNotificationAction(MUTE_ACTION_ID, dm({ chat_scope: 'v2' }), undefined);
    expect(mockPatchMute).toHaveBeenLastCalledWith('55', true, 'tok', true);
  });

  it('mutes on the phone only when the generation is unknown', async () => {
    await handleMessageNotificationAction(MUTE_ACTION_ID, dm(), undefined);
    expect(mockSetMuted).toHaveBeenCalledWith('55', true);
    expect(mockPatchMute).not.toHaveBeenCalled();
    expect(mockClear).toHaveBeenCalledWith('55');
  });
});

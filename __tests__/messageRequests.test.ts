import {
  isEmptyRequest,
  isSameChat,
  isV2Message,
  revertAccepted,
  singleFlight,
  upsertAccepted,
} from '../src/services/messageRequests';

describe('message requests', () => {
  it('a chat that was only opened is not a request', () => {
    expect(isEmptyRequest({ status: 'REQUESTED', messages: [] })).toBe(true);
    expect(isEmptyRequest({ status: 'REQUESTED', messages: [{ content: 'hi' }] })).toBe(false);
    expect(isEmptyRequest({ status: 'REQUESTED', lastMessage: { content: 'hi' } })).toBe(false);
    expect(isEmptyRequest({ status: 'ACTIVE', messages: [] })).toBe(false);
  });

  it('does not mix up v1 and v2 chats that share an id', () => {
    expect(isSameChat({ chatId: '5', type: 'accepted', v1: true }, { id: '5', isV1Chat: true })).toBe(true);
    expect(isSameChat({ chatId: '5', type: 'accepted', v1: false }, { id: '5', isV1Chat: true })).toBe(false);
    expect(isV2Message({ viewerRead: false })).toBe(true);
    expect(isV2Message({ read: false })).toBe(false);
  });

  it('adds the accepted chat once and can undo it', () => {
    const chat = { id: '5', isV1Chat: true, needsAcceptance: true };
    const added = upsertAccepted([], chat);
    expect(added).toEqual([{ ...chat, needsAcceptance: false }]);
    expect(upsertAccepted(added, chat)).toHaveLength(1);
    expect(revertAccepted(added, chat)).toEqual([]);
    const other = [{ id: '5', isV1Chat: false }];
    expect(upsertAccepted(other, chat)).toBe(other);
    expect(revertAccepted(other, chat)).toEqual(other);
  });

  it('double tap runs once', async () => {
    const run = jest.fn(async () => 'ok');
    const [a, b] = await Promise.all([singleFlight('k', run), singleFlight('k', run)]);
    expect([a, b]).toEqual(['ok', 'ok']);
    expect(run).toHaveBeenCalledTimes(1);
    await singleFlight('k', run);
    expect(run).toHaveBeenCalledTimes(2);
  });
});

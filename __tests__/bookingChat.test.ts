import { bookingChatId, isBookingOver, ordinaryChatWith } from '../src/services/bookingChat';

const row = (id: string, over: object = {}) => ({ id, name: 'R', preview: '', time: '', unreadCount: 0, messages: [], peerUserId: 'u1', ...over }) as any;

describe('booking chats stay apart from the ordinary chat', () => {
  it('never offers a booking chat as the ordinary chat', () => {
    const list = [row('9', { bookingId: 4, bookingKind: 'call' }), row('g', { isGroup: true }), row('2')];
    expect(ordinaryChatWith(list, 'u1')?.id).toBe('2');
    expect(ordinaryChatWith(list.slice(0, 2), 'u1')).toBeUndefined();
    expect(ordinaryChatWith(list, null)).toBeUndefined();
  });
  it('uses the chat the server made, asks for one otherwise, and never falls back', async () => {
    const fetchMock = jest.fn();
    (globalThis as any).fetch = fetchMock;
    expect(await bookingChatId({ id: 4, chatThreadId: 90 }, 't')).toBe('90');
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ responseObject: { chatId: 91 } }) });
    expect(await bookingChatId({ id: 4, chatThreadId: null }, 't')).toBe('91');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/bookings\/4\/chat$/);
    fetchMock.mockResolvedValueOnce({ ok: false });
    expect(await bookingChatId({ id: 4, chatThreadId: null }, 't')).toBeNull();
  });
  it('knows which bookings are over', () => {
    expect(['PENDING', 'CONFIRMED', 'IN_CALL'].some(isBookingOver)).toBe(false);
    expect(['COMPLETED', 'CANCELLED', 'NO_SHOW', 'CLOSED'].every(isBookingOver)).toBe(true);
  });
});

import { chatReceiptsKey, withoutSeen } from '../chatReceipts';

describe('per-chat read receipts', () => {
  it('keeps v1 and v2 chats with the same id apart', () => {
    expect(chatReceiptsKey('7', true)).not.toBe(chatReceiptsKey('7', false));
  });

  it('drops "Seen" without touching the cached message', () => {
    const msg = { id: 1, delivery: { state: 'read' } };
    expect(withoutSeen(msg).delivery).toBeUndefined();
    expect(msg.delivery.state).toBe('read');
    expect(withoutSeen(msg)).toBe(withoutSeen(msg));
  });

  it('leaves other states alone', () => {
    const msg = { id: 2, delivery: { state: 'delivered' } };
    expect(withoutSeen(msg)).toBe(msg);
  });
});

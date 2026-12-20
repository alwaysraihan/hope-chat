import { formatChatListPreview } from '../chatMessagePreview';

describe('formatChatListPreview sender prefix', () => {
  it('prefixes your own last message with You: (camelCase senderId)', () => {
    expect(formatChatListPreview({ content: 'hello', senderId: '42', messageType: 'text' }, '42')).toBe('You: hello');
  });
  it('also accepts a snake_case sender_id from group rows', () => {
    const last = { content: 'hello', sender_id: '42' } as unknown as Parameters<typeof formatChatListPreview>[0];
    expect(formatChatListPreview(last, '42')).toBe('You: hello');
  });
  it('shows someone else\'s message without a prefix', () => {
    expect(formatChatListPreview({ content: 'hello', senderId: '7', messageType: 'text' }, '42')).toBe('hello');
  });
});

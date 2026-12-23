import { formatChatListPreview, liveLocationSystemPreview, serverLinePreview } from '../chatMessagePreview';

describe('live location system lines in the chat list', () => {
  it('reads "You stopped…" for your own, with no "You:" prefix', () => {
    expect(
      formatChatListPreview({ content: 'Raihan Sarkar stopped sharing live location', senderId: 'u1' } as any, 'u1', { isGroup: true } as any),
    ).toBe('You stopped sharing live location');
  });
  it('keeps the name for someone else, with no prefix', () => {
    expect(
      formatChatListPreview({ content: 'Saudi stopped sharing live location', senderId: 'u2' } as any, 'u1', { isGroup: true, senderName: 'Saudi' } as any),
    ).toBe('Saudi stopped sharing live location');
  });
  it('has Bangla copy', () => {
    expect(liveLocationSystemPreview('Raihan stopped sharing live location', true, 'bn')).toBe('আপনি লাইভ লোকেশন শেয়ার করা বন্ধ করেছেন');
    expect(liveLocationSystemPreview("Raihan's live location ended", false, 'bn')).toBe('Raihan-এর লাইভ লোকেশন শেষ হয়েছে');
    expect(liveLocationSystemPreview("Raihan's live location ended", true, 'en')).toBe('Your live location ended');
  });
  it('leaves other text alone', () => {
    expect(liveLocationSystemPreview('hello', true, 'en')).toBeNull();
  });
});

it('names the person once on lines the server writes', () => {
  expect(serverLinePreview('Raihan Sarkar pinned a message', true)).toBe('You pinned a message');
  expect(serverLinePreview('Raihan Sarkar pinned a message', false)).toBe('Raihan Sarkar pinned a message');
  expect(serverLinePreview('Sadia is now an admin', true)).toBe('Sadia is now an admin');
  expect(serverLinePreview('Call ended', false)).toBe('Call ended');
  expect(serverLinePreview('I will call you later', true)).toBeNull();
  expect(formatChatListPreview({ content: 'Call ended', senderId: '9' } as any, '1', { isGroup: true, senderName: 'Raihan Sarkar' } as any)).toBe('Call ended');
});

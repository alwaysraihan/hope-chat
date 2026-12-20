import { formatChatListPreview } from '../chatMessagePreview';
import { settleGroupPreview, __resetGoodPreviews } from '../groupPreviewSettle';

const g = { isGroup: true, senderName: 'Raihan Sarkar' };

describe('formatChatListPreview in groups', () => {
  it('prefixes the first name for others, You for own', () => {
    expect(formatChatListPreview({ content: 'hi', senderId: '7' }, '42', g)).toBe('Raihan: hi');
    expect(formatChatListPreview({ content: 'hi', senderId: '42' }, '42', g)).toBe('You: hi');
  });
  it('does not prefix 1:1 or when the name is unknown', () => {
    expect(formatChatListPreview({ content: 'hi', senderId: '7' }, '42', { isGroup: false, senderName: 'A' })).toBe('hi');
    expect(formatChatListPreview({ content: 'hi', senderId: '7' }, '42', { isGroup: true })).toBe('hi');
  });
  it('caps long first names', () => {
    const out = formatChatListPreview({ content: 'hi', senderId: '7' }, '42', { isGroup: true, senderName: 'Abcdefghijklmnopqrstuvwxyz' });
    expect(out.startsWith('Abcdefghijklm…: hi')).toBe(true);
  });
  const cases: Array<[string, Record<string, unknown>, string]> = [
    ['photo', { content: 'https://x.test/a.jpg' }, '📷 Sent a photo'],
    ['video', { content: 'https://x.test/a.mp4' }, '🎬 Sent a video'],
    ['voice', { content: 'https://x.test/a.m4a', messageType: 'voice', duration: 7 }, '🎤 Voice message · 0:07'],
    ['file', { messageType: 'file', meta: { name: 'plan.pdf' } }, '📎 File · plan.pdf'],
    ['location', { messageType: 'location' }, '📍 Location'],
    ['live location', { messageType: 'location_live' }, '📍 Live location'],
    ['contact', { messageType: 'contact', meta: { name: 'Demo Person' } }, '👤 Contact · Demo Person'],
    ['sticker', { messageType: 'sticker' }, 'Sticker'],
    ['gif', { messageType: 'gif' }, 'GIF'],
  ];
  it.each(cases)('%s', (_n, row, body) => {
    expect(formatChatListPreview({ senderId: '7', ...row } as any, '42', g)).toBe(`Raihan: ${body}`);
    expect(formatChatListPreview({ senderId: '42', ...row } as any, '42', g)).toBe(`You: ${body}`);
  });
  it('deleted and system rows carry no name', () => {
    expect(formatChatListPreview({ senderId: '7', deletedAt: '2026-01-01' }, '42', g)).toBe('Message deleted');
    expect(formatChatListPreview({ senderId: '42', deletedAt: '2026-01-01' }, '42', g)).toBe('You unsent a message');
    expect(formatChatListPreview({ senderId: '7', messageType: 'system', content: 'Sam added Lee' }, '42', g)).toBe('Sam added Lee');
  });
});

describe('settleGroupPreview (reaction must not replace a good preview)', () => {
  beforeEach(() => __resetGoodPreviews());
  it('keeps the earlier readable preview for an unreadable reaction row', () => {
    expect(settleGroupPreview('c1', 'm1', { content: 'x' }, 'Raihan: hello', false, true)).toBe('Raihan: hello');
    expect(settleGroupPreview('c1', 'm2', { messageType: 'reaction' }, '🔒 Message', true, true)).toBe('Raihan: hello');
    expect(settleGroupPreview('c1', 'm2', {}, '🔒 Message', true, true)).toBe('Raihan: hello');
  });
  it('shows the lock for a genuinely new unreadable text message', () => {
    settleGroupPreview('c1', 'm1', {}, 'Raihan: hello', false, true);
    expect(settleGroupPreview('c1', 'm3', { messageType: 'text' }, '🔒 Message', true, true)).toBe('🔒 Message');
  });
  it('is a no-op outside groups', () => {
    expect(settleGroupPreview('c1', 'm2', {}, 'Sent a message', true, false)).toBe('Sent a message');
  });
});

describe('splitPreviewIcon with a group sender prefix', () => {
  const { splitPreviewIcon } = require('../../components/home/previewIcon');
  it('keeps "Name: " as the prefix when an icon follows', () => {
    expect(splitPreviewIcon('Raihan: 📷 Sent a photo')).toEqual({ icon: 'photo', text: 'Sent a photo', prefix: 'Raihan: ' });
    expect(splitPreviewIcon('Raihan: 📎 File · a.pdf').icon).toBe('file');
  });
  it('does not treat plain text with a colon as a sender', () => {
    expect(splitPreviewIcon('Note: bring water')).toEqual({ icon: null, text: 'Note: bring water', prefix: '' });
  });
});

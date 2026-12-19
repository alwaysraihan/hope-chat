import { decodePollText, encodePollText } from '../pollWire';
import { mapApiMessageToTimeline } from '../../chatMessagePreview';

describe('poll wire text', () => {
  it('round-trips question and options', () => {
    const s = encodePollText({ question: 'Kobe?', options: ['Shukro', 'Shoni'] });
    expect(decodePollText(s)).toEqual({ question: 'Kobe?', options: ['Shukro', 'Shoni'] });
  });
  it('ignores ordinary text and other JSON', () => {
    expect(decodePollText('hello')).toBeNull();
    expect(decodePollText('{"a":1}')).toBeNull();
  });
  it('maps a decrypted poll message to a poll, and an unreadable one to the fallback', () => {
    const ok = mapApiMessageToTimeline({ id: 1, messageType: 'poll', meta: { pollId: 9 }, content: encodePollText({ question: 'Q', options: ['a', 'b'] }) } as any);
    expect((ok as any).poll).toEqual({ pollId: '9', question: 'Q', options: ['a', 'b'] });
    const bad = mapApiMessageToTimeline({ id: 2, messageType: 'poll', meta: { pollId: 9 }, content: 'HCG1:xyz', fallbackText: 'Poll' } as any);
    expect((bad as any).poll).toBeUndefined();
    expect(bad.text).toBe('Poll');
  });
});

describe('chat list preview for polls', () => {
  const { formatChatListPreview } = require('../../chatMessagePreview');
  it('shows the question, not the old-app text', () => {
    expect(formatChatListPreview({ content: encodePollText({ question: 'Which day', options: ['a', 'b'] }), senderId: 'u2' }, 'u1')).toBe('📊 Which day');
    expect(formatChatListPreview({ content: 'Poll (update HopeChat to view this message)', senderId: 'u1' }, 'u1')).toBe('You: Poll');
  });
});

describe('chat list preview for server missed-call rows', () => {
  const { formatChatListPreview } = require('../../chatMessagePreview');
  it('the caller sees No answer, the callee sees Missed', () => {
    expect(formatChatListPreview({ content: '📞 Missed voice call', senderId: 'u1' }, 'u1')).toBe('📞 Voice call · No answer');
    expect(formatChatListPreview({ content: '📞 Missed voice call', senderId: 'u2' }, 'u1')).not.toContain('No answer');
  });
});

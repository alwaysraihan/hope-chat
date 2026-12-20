import { splitPreviewIcon } from '../src/components/home/previewIcon';

describe('splitPreviewIcon', () => {
  it('turns the call emoji into an icon key and strips it', () => {
    expect(splitPreviewIcon('📞 Voice call · 1:11')).toEqual({ icon: 'call', text: 'Voice call · 1:11', prefix: '' });
  });
  it('marks missed calls', () => {
    expect(splitPreviewIcon('📞 Missed voice call').icon).toBe('callMissed');
    expect(splitPreviewIcon('📹 Missed video call').icon).toBe('callMissed');
  });
  it('keeps the "You: " prefix and maps the story reply', () => {
    expect(splitPreviewIcon('You: ↩️ Replied to a story')).toEqual({ icon: 'reply', text: 'Replied to a story', prefix: 'You: ' });
    expect(splitPreviewIcon('↩️ Replied to your story').icon).toBe('reply');
    expect(splitPreviewIcon('You: hello')).toEqual({ icon: null, text: 'You: hello', prefix: '' });
  });
  it('handles photo, voice and plain text', () => {
    expect(splitPreviewIcon('📷 Sent a photo')).toEqual({ icon: 'photo', text: 'Sent a photo', prefix: '' });
    expect(splitPreviewIcon('🎤 Voice message · 0:12').icon).toBe('voice');
    expect(splitPreviewIcon('Hello 📞')).toEqual({ icon: null, text: 'Hello 📞', prefix: '' });
    expect(splitPreviewIcon('')).toEqual({ icon: null, text: '', prefix: '' });
  });
});

describe('splitPreviewIcon: deleted and missed video', () => {
  const { splitPreviewIcon } = require('../src/components/home/previewIcon');
  it('says an own deleted message the way the thread does', () => {
    expect(splitPreviewIcon('You: This message has been deleted.')).toEqual({
      icon: 'deleted',
      text: 'You unsent a message',
      prefix: '',
    });
    expect(splitPreviewIcon('This message was deleted').text).toBe('Message deleted');
  });
  it('marks a missed video call as missed', () => {
    expect(splitPreviewIcon('📹 Missed video call').icon).toBe('callMissed');
    expect(splitPreviewIcon('📹 Video call · 2:31').icon).toBe('video');
  });
});

describe('splitPreviewIcon: booking messages', () => {
  const { splitPreviewIcon } = require('../src/components/home/previewIcon');
  it('does not claim a booking is confirmed', () => {
    expect(splitPreviewIcon('You: 📞 CALL BOOKING CONFIRMED')).toEqual({ icon: 'booking', text: 'Booked a call', prefix: 'You: ' });
    expect(splitPreviewIcon('🌟 HOPE WISH CONFIRMED').text).toBe('Booked a Hope Wish');
  });
});

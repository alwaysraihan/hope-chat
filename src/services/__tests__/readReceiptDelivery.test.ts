import { mapApiMessageToTimeline } from '../chatMessagePreview';

describe('read receipts in the timeline', () => {
  const base = { id: 1, content: 'hi', messageType: 'text', senderId: 'me', createdAt: '2026-12-20T10:00:00Z' };

  it('v2: the viewer having read their own message is not "Seen"', () => {
    const r: any = mapApiMessageToTimeline({ ...base, read: true, viewerRead: true, recipientRead: false } as any);
    expect(r.delivery?.state).not.toBe('read');
  });

  it('v2: recipientRead true is "Seen"', () => {
    const r: any = mapApiMessageToTimeline({ ...base, read: true, recipientRead: true } as any);
    expect(r.delivery?.state).toBe('read');
  });

  it('v1 (no recipientRead): read still means "Seen"', () => {
    const r: any = mapApiMessageToTimeline({ ...base, read: true } as any);
    expect(r.delivery?.state).toBe('read');
  });
});

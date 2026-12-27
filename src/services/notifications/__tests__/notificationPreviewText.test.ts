import { notificationPreviewText } from '../notificationPreviewText';

describe('notificationPreviewText', () => {
  it.each([
    ['📍 Live location: https://maps.apple.com/?ll=23.78000,90.41000\n#k=abcDEF', 'Live location'],
    ['📍 Location request: please share your location', 'Location request'],
    ['📍 Location: https://maps.apple.com/?ll=23.78000,90.41000', 'Location'],
    ['https://cdn.hopenity.com/x/upload-1.jpg?v=2', '📷 Photo'],
    ['https://cdn.hopenity.com/stickers/3/a.png?sticker=beat', 'Sticker'],
    ['https://cdn.hopenity.com/x/upload-1.mp4', '🎬 Video'],
    ['https://cdn.hopenity.com/x/upload-1.m4a', '🎤 Voice message'],
    ['https://cdn.hopenity.com/x/blob', '📎 Attachment'],
    ['https://cdn.hopenity.com/d.pdf#hcfile=1&n=My%20Report.pdf&s=48213', '📎 My Report.pdf'],
    [`https://cdn.hopenity.com/files/enc/a.bin#hce=${'k'.repeat(43)}.900.jpg`, '📷 Photo'],
    [`https://cdn.hopenity.com/files/enc/a.bin#hcfile=1&n=Bill.pdf&s=9&k=${'k'.repeat(43)}`, '📎 Bill.pdf'],
    ['{"hcPoll":1,"q":"Lunch?","o":["a","b"]}', '📊 Lunch?'],
    ['__hopechat_post__:{"postId":"1"}', '📝 Shared a post'],
    ['__hopechat_media__:{"kind":"voice","url":"https://x/a"}', '🎤 Voice message'],
    ['JSON:{"type":"donation_request"}', '💝 Donation request'],
  ])('labels %s', (wire, label) => {
    expect(notificationPreviewText(wire)).toBe(label);
  });

  it.each(['hello', 'https://example.com/article', 'see https://cdn.hopenity.com/a.jpg', ''])(
    'leaves %p as written',
    text => {
      expect(notificationPreviewText(text)).toBe(text);
    },
  );
});

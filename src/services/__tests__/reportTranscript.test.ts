jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({ getString: () => undefined, set: () => undefined, remove: () => undefined }),
}));

import { buildReportMessages } from '../reportTranscript';
import { DECRYPTING_TEXT } from '../e2ee/decryptState';
import type { ExtendedMessage } from '../../components/types/chat';

const msg = (i: number, extra: Partial<ExtendedMessage> = {}): ExtendedMessage => ({
  _id: String(i),
  text: `m${i}`,
  createdAt: new Date(2026, 0, 1, 0, i),
  user: { _id: 'u1', name: 'Ana' },
  ...extra,
});

describe('buildReportMessages', () => {
  it('keeps the last 20, oldest first, from a newest-first list', () => {
    const out = buildReportMessages(Array.from({ length: 30 }, (_, i) => msg(i)).reverse());
    expect(out).toHaveLength(20);
    expect(out[0].text).toBe('m10');
    expect(out[19].text).toBe('m29');
  });

  it('skips system lines, deleted, unsent and unreadable messages', () => {
    const out = buildReportMessages([
      msg(1, { system: true }),
      msg(2, { messageKind: 'call_log' }),
      msg(3, { deleted: true }),
      msg(4, { failed: true }),
      msg(5, { text: DECRYPTING_TEXT }),
      msg(6),
    ]);
    expect(out.map(m => m.text)).toEqual(['m6']);
  });

  it('caps text and sends media as type and web link only', () => {
    const [long, photo] = buildReportMessages([
      msg(1, { text: 'x'.repeat(3000) }),
      msg(2, { text: '', media: { type: 'image', localUri: 'file:///a.jpg', remoteUri: 'https://cdn/a.jpg' } }),
    ]);
    expect(long.text).toHaveLength(2000);
    expect(photo.media).toEqual({ type: 'image', url: 'https://cdn/a.jpg' });
    expect(photo.text).toBeUndefined();
  });

  it('leaves out messages that have disappeared', () => {
    expect(buildReportMessages([msg(1)], { timer: { seconds: 60, since: 0 } as never })).toEqual([]);
  });
});

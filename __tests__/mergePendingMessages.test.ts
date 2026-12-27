import { mergePendingMessages } from '../src/context/mergePendingMessages';

const msg = (id: string, at: number, extra: Record<string, unknown> = {}) =>
  ({ _id: id, text: id, createdAt: new Date(at), user: { _id: 'me' }, ...extra }) as any;

describe('mergePendingMessages', () => {
  // Server rows carry the server's clock; this phone runs 10 s behind it.
  const fresh = [msg('a', 100_000), msg('b', 110_000)];

  it('keeps a message still sending below everything already delivered', () => {
    const sending = msg('s', 101_000, { pending: true });
    expect(mergePendingMessages(fresh, [sending]).map(m => m._id)).toEqual(['a', 'b', 's']);
  });

  it('keeps several sending messages in the order they were sent', () => {
    const s1 = msg('s1', 90_000, { pending: true });
    const s2 = msg('s2', 89_000, { pending: true });
    expect(mergePendingMessages(fresh, [s1, s2]).map(m => m._id)).toEqual(['a', 'b', 's1', 's2']);
  });

  it('puts a failed message back at its time', () => {
    const failed = msg('f', 105_000, { failed: true });
    expect(mergePendingMessages(fresh, [failed]).map(m => m._id)).toEqual(['a', 'f', 'b']);
  });

  it('returns the page unchanged when nothing is kept', () => {
    expect(mergePendingMessages(fresh, [])).toBe(fresh);
  });
});

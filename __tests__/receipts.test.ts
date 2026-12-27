import { applyDelivered, applyRead, groupSeenByMessage, keepDeliveryUpgrades, latestSeenOwnId, receiptIndicator, seenThrough,
  newestPeerMessageId,
  readMarkDelay,
} from '../src/utils/receipts';
import { mergeFetchedAsc } from '../src/utils/messageMerge';
import type { ExtendedMessage } from '../src/components/types/chat';

const msg = (o: Partial<ExtendedMessage> & { _id: string }): ExtendedMessage =>
  ({
    text: 'hi',
    createdAt: new Date('2026-01-01T10:00:00Z'),
    user: { _id: 'me1' },
    ...o,
  }) as ExtendedMessage;

const later = new Date('2026-01-01T11:00:00Z');

describe('receipts', () => {
  it('marks only my sent messages up to the read time as seen', () => {
    const list = [msg({ _id: '1' }), msg({ _id: '2', user: { _id: 'peer' } }), msg({ _id: '3', createdAt: later }), msg({ _id: '4', pending: true })];
    const out = applyRead(list, 'me1', '2026-01-01T10:30:00Z');
    expect(out.map(m => m.delivery?.state)).toEqual(['read', undefined, undefined, undefined]);
    expect(latestSeenOwnId(out, 'me1')).toBe('1');
    expect(applyRead(out, 'me1', '2026-01-01T10:30:00Z')).toBe(out);
  });

  it('a delivered message covers my earlier ones, not later or unsent ones', () => {
    const list = [msg({ _id: '4' }), msg({ _id: '7' }), msg({ _id: '9' }), msg({ _id: 'tmp-1', pending: true })];
    expect(applyDelivered(list, 'me1', new Set(['7'])).map(m => m.delivery?.state)).toEqual(['delivered', 'delivered', undefined, undefined]);
    expect(applyDelivered(list, 'me1', new Set())).toBe(list);
  });

  it('never downgrades seen to delivered', () => {
    const list = [msg({ _id: '1', delivery: { state: 'read' } }), msg({ _id: '2' })];
    const out = applyDelivered(list, 'me1', new Set(['1', '2']));
    expect(out.map(m => m.delivery?.state)).toEqual(['read', 'delivered']);
  });

  it('keeps live upgrades when the server list has none', () => {
    const out = keepDeliveryUpgrades([msg({ _id: '1', delivery: { state: 'delivered' } })], [msg({ _id: '1' })]);
    expect(out[0]!.delivery?.state).toBe('delivered');
  });

  it('lets a poll upgrade delivery but not downgrade it', () => {
    const up = mergeFetchedAsc([msg({ _id: '1', delivery: { state: 'delivered' } })], [msg({ _id: '1', delivery: { state: 'read' } })]);
    expect(up?.[0]!.delivery?.state).toBe('read');
    expect(mergeFetchedAsc([msg({ _id: '1', delivery: { state: 'read' } })], [msg({ _id: '1' })])).toBeNull();
  });

  it('shows Messenger marks on the newest message and the avatar on the last seen one', () => {
    const base = { isOwn: true, isNewest: true, isSeenAnchor: false, delivery: undefined };
    expect(receiptIndicator({ ...base, pending: true })).toBe('sending');
    expect(receiptIndicator(base)).toBe('sent');
    expect(receiptIndicator({ ...base, delivery: 'delivered' })).toBe('delivered');
    expect(receiptIndicator({ ...base, delivery: 'read', isSeenAnchor: true })).toBe('seen');
    expect(receiptIndicator({ ...base, isNewest: false, delivery: 'delivered' })).toBeNull();
    expect(receiptIndicator({ ...base, isNewest: false, delivery: 'read', isSeenAnchor: true })).toBe('seen');
    expect(receiptIndicator({ ...base, failed: true })).toBeNull();
    expect(receiptIndicator({ ...base, isOwn: false })).toBeNull();
  });

  it('stops at delivered in groups', () => {
    expect(receiptIndicator({ isOwn: true, isNewest: true, isSeenAnchor: false, delivery: 'read', isGroup: true })).toBe('delivered');
  });
});

describe('group seen-by avatars', () => {
  const list = [
    msg({ _id: '1', readByUserIds: ['a', 'b', 'me1'] }),
    msg({ _id: '2', readByUserIds: ['a'] }),
    msg({ _id: '3', user: { _id: 'b' }, readByUserIds: [] }),
  ];

  it('shows each reader once, at their newest read message, never me', () => {
    expect([...groupSeenByMessage(list, 'me1')]).toEqual([['2', ['a']], ['1', ['b']]]);
  });

  it('moves a reader with a live event, skipping their own message', () => {
    expect([...groupSeenByMessage(list, 'me1', new Map([['b', 3]]))]).toEqual([['2', ['b', 'a']]]);
    expect([...groupSeenByMessage(list, 'me1', new Map([['a', 3]]))]).toEqual([['3', ['a']], ['1', ['b']]]);
  });

  it('shows nothing for an older server', () => {
    expect(groupSeenByMessage([msg({ _id: '1' })], 'me1').size).toBe(0);
  });
});

describe('seenThrough', () => {
  const list = [msg({ _id: '1' }), msg({ _id: '2' }), msg({ _id: '3' })];
  const seen = new Map([
    ['2', ['ana']],
    ['3', ['bo', 'cy']],
  ]);
  it('counts readers placed under this message and every later one', () => {
    expect(seenThrough(seen, list, '1')).toEqual(['ana', 'bo', 'cy']);
    expect(seenThrough(seen, list, '2')).toEqual(['ana', 'bo', 'cy']);
    expect(seenThrough(seen, list, '3')).toEqual(['bo', 'cy']);
  });
  it('falls back to the avatars under the message when it is not in the list', () => {
    expect(seenThrough(seen, list, '9')).toEqual([]);
    expect(seenThrough(seen, [], '3')).toEqual(['bo', 'cy']);
  });
});

describe('telling the sender I have seen it', () => {
  const m = (id: number, user: string, extra = {}) =>
    ({ _id: id, text: 'x', createdAt: new Date(id), user: { _id: user }, ...extra }) as any;

  it('looks at the newest message from someone else, skipping mine and system lines', () => {
    expect(newestPeerMessageId([m(1, 'peer'), m(2, 'peer'), m(3, 'me'), m(4, 'peer', { system: true })], 'me')).toBe('2');
    expect(newestPeerMessageId([m(1, 'me')], 'me')).toBeNull();
  });

  it('is instant for a new message, and grouped only while messages pour in', () => {
    expect(readMarkDelay(10_000, 0)).toBe(0);
    expect(readMarkDelay(10_000, 9_900)).toBe(700);
    expect(readMarkDelay(10_000, 9_200)).toBe(0);
    expect(readMarkDelay(10_000, 99_000)).toBe(800); // the phone's clock went back
  });
});

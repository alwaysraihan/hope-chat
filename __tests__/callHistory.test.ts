import { sortAndFilterCalls, callSummary, formatCallWhen, type CallRecord } from '../src/services/v2/callHistory';

const mk = (id: string, startedAt: number, missed = false, kind: 'audio' | 'video' = 'audio', direction: 'incoming' | 'outgoing' = 'incoming'): CallRecord => ({
  id, conversationId: id, name: id, kind, direction, missed, startedAt,
});

describe('call history helpers', () => {
  const calls = [mk('a', 100), mk('b', 300, true), mk('c', 200, true)];
  it('sorts newest first without mutating', () => {
    expect(sortAndFilterCalls(calls, 'all').map(c => c.id)).toEqual(['b', 'c', 'a']);
    expect(calls[0].id).toBe('a');
  });
  it('filters missed', () => {
    expect(sortAndFilterCalls(calls, 'missed').map(c => c.id)).toEqual(['b', 'c']);
  });
  it('summarises direction, kind and Missed in words', () => {
    expect(callSummary(mk('x', 1, true))).toBe('Missed');
    expect(callSummary(mk('x', 1, false, 'video', 'outgoing'))).toBe('Outgoing · video');
    expect(callSummary(mk('x', 1, false, 'audio', 'incoming'))).toBe('Incoming');
  });
  it('formats when', () => {
    const now = new Date(2026, 11, 17, 15, 0).getTime();
    expect(formatCallWhen(now - 5 * 60_000, now)).toBe('5m');
    expect(formatCallWhen(now - 2 * 3600_000, now)).toBe('2h');
    expect(formatCallWhen(new Date(2026, 11, 16, 9, 0).getTime(), now)).toBe('Yesterday');
    expect(formatCallWhen(new Date(2026, 11, 13, 9, 0).getTime(), now)).toBe('Sun');
    expect(formatCallWhen(new Date(2026, 10, 1, 9, 0).getTime(), now)).toBe('1/11');
  });
});

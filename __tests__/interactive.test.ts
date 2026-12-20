const mockStore = new Map<string, string>();
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({ getString: (k: string) => mockStore.get(k), set: (k: string, v: string) => mockStore.set(k, v), remove: (k: string) => mockStore.delete(k) }),
}));
import {
  transliterateBanglish, banglishSuggestion, applyBanglish, pollPercent, isPollClosed, pollDraftValid, nextVotes,
  activeMentionQuery, insertMention, filterMembers, buildCatchUp, searchIndex, highlightParts, shouldAutoDownload,
  DEFAULT_DATA_SAVER, cleanQuickReplies, scheduleQuickTimes, shouldOfferCatchUp, PollData,
  addScheduled, listScheduled, dueScheduled, removeScheduled, saveMessage, isSaved, unsaveMessage, addReminder, snoozeReminder,
  indexMessages, searchChat, liveLocationAvailable, locationMessageText, nativeMapsUrl,
} from '../src/services/v2/interactive';

describe('banglish', () => {
  it('transliterates common words', () => {
    expect(transliterateBanglish('ami ashbo')).toBe('আমি আশবো'.replace('আশবো', 'আসবো'));
    expect(transliterateBanglish('kemon acho')).toBe('কেমন আছো');
    expect(transliterateBanglish('kaj')).toBe('কাজ');
    expect(transliterateBanglish('chai')).toBe('চাই');
  });
  it('suggests for the last word only', () => {
    expect(banglishSuggestion('hello tumi')).toEqual({ word: 'tumi', bangla: 'তুমি' });
    expect(banglishSuggestion('123')).toBeNull();
    expect(applyBanglish('ok ami')).toBe('ok আমি');
  });
});

describe('polls', () => {
  const p: PollData = { id: '1', question: 'q', multiple: false, anonymous: false, closesAt: null, closedAt: null, myVotes: ['a'], createdByMe: false,
    options: [{ id: 'a', text: 'A', votes: 1 }, { id: 'b', text: 'B', votes: 3 }] };
  it('percent, close, votes', () => {
    expect(pollPercent(p, p.options[1])).toBe(75);
    expect(isPollClosed({ ...p, closesAt: 5 }, 10)).toBe(true);
    expect(isPollClosed(p)).toBe(false);
    expect(nextVotes(p, 'b')).toEqual(['b']);
    expect(nextVotes({ ...p, multiple: true }, 'b')).toEqual(['a', 'b']);
    expect(nextVotes(p, 'a')).toEqual([]);
  });
  it('validates drafts', () => {
    expect(pollDraftValid('q', ['a', ' '])).toBe(false);
    expect(pollDraftValid('q', ['a', 'b'])).toBe(true);
    expect(pollDraftValid('', ['a', 'b'])).toBe(false);
  });
});

describe('mentions', () => {
  it('parses and inserts', () => {
    expect(activeMentionQuery('hi @sa')).toBe('sa');
    expect(activeMentionQuery('mail a@b')).toBeNull();
    expect(insertMention('hi @sa', 'Sadia')).toBe('hi @Sadia ');
    const r = filterMembers([{ id: '1', name: 'Rafi' }, { id: '2', name: 'Sadia', recent: true }], '');
    expect(r[0].name).toBe('Sadia');
  });
});

describe('catch up, search, data saver, quick replies', () => {
  it('builds a summary from messages', () => {
    const msgs = Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, sender: i % 2 ? 'A' : 'B', text: i === 3 ? 'Kobe dekha hobe amader? 5:30 e' : `message number ${i} here`, at: i }));
    const s = buildCatchUp(msgs, undefined, 2);
    expect(s.count).toBe(6);
    expect(s.points.length).toBe(2);
    expect(s.points.some(x => x.messageId === '3')).toBe(true);
    expect(shouldOfferCatchUp(49)).toBe(false);
    expect(shouldOfferCatchUp(50)).toBe(true);
  });
  it('searches and highlights', () => {
    const items = [{ id: '1', sender: 'a', text: 'Hello World', at: 1, kind: 'text' as const }, { id: '2', sender: 'a', text: 'http://x.com', at: 2, kind: 'link' as const }];
    expect(searchIndex(items, 'world').length).toBe(1);
    expect(searchIndex(items, '', 'link')[0].id).toBe('2');
    expect(highlightParts('Hello World', 'o')).toHaveLength(5);
  });
  it('data saver', () => {
    expect(shouldAutoDownload('photos', false, DEFAULT_DATA_SAVER)).toBe(true);
    const on = { ...DEFAULT_DATA_SAVER, enabled: true };
    expect(shouldAutoDownload('photos', false, on)).toBe(false);
    expect(shouldAutoDownload('photos', true, on)).toBe(true);
    expect(shouldAutoDownload('videos', true, on)).toBe(false);
  });
  it('quick replies cap', () => {
    expect(cleanQuickReplies(Array(15).fill('x')).length).toBe(10);
    expect(cleanQuickReplies([' ', 'a'])).toEqual(['a']);
  });
  it('quick times are in the future', () => {
    const now = new Date(2026, 11, 17, 10, 0).getTime();
    scheduleQuickTimes(now).forEach(t => expect(t.at).toBeGreaterThan(now));
  });
});

describe('device mockStore', () => {
  beforeEach(() => mockStore.clear());
  it('schedules, orders and removes', () => {
    const a = addScheduled({ chatId: 'c', chatName: 'C', text: 'later', sendAt: 200 })!;
    addScheduled({ chatId: 'c', chatName: 'C', text: 'sooner', sendAt: 100 });
    expect(listScheduled()[0].text).toBe('sooner');
    expect(dueScheduled(150)).toHaveLength(1);
    removeScheduled(a.id);
    expect(listScheduled()).toHaveLength(1);
    expect(addScheduled({ chatId: 'c', chatName: 'C', text: '  ', sendAt: 1 })).toBeNull();
  });
  it('saves and unsaves', () => {
    saveMessage({ chatId: 'c', chatName: 'C', messageId: 'm', sender: 's', text: 't', kind: 'text' });
    saveMessage({ chatId: 'c', chatName: 'C', messageId: 'm', sender: 's', text: 't', kind: 'text' });
    expect(isSaved('c', 'm')).toBe(true);
    unsaveMessage('c', 'm');
    expect(isSaved('c', 'm')).toBe(false);
  });
  it('reminders snooze', () => {
    const r = addReminder({ chatId: 'c', chatName: 'C', messageId: 'm', preview: 'p', remindAt: 5 });
    snoozeReminder(r.id);
    expect(r.id).toBeTruthy();
  });
  it('indexes and searches on device', () => {
    indexMessages('c', [{ id: '1', sender: 'a', text: 'find me', at: 1, kind: 'text' }]);
    expect(searchChat('c', 'find')).toHaveLength(1);
    expect(liveLocationAvailable()).toBe(true);
    expect(locationMessageText({ lat: 23.8103, lng: 90.4125 })).toBe('\u{1F4CD} Location: https://maps.apple.com/?ll=23.81030,90.41250');
    expect(nativeMapsUrl({ lat: 1, lng: 2 }, 'android')).toBe('geo:1.00000,2.00000?q=1.00000,2.00000');
  });
});

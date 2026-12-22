const mockStore = new Map<string, string>();
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (k: string) => mockStore.get(k),
    set: (k: string, v: string) => mockStore.set(k, v),
    remove: (k: string) => mockStore.delete(k),
    getAllKeys: () => [...mockStore.keys()],
  }),
}));
import {
  extractLinks, findRanges, linkHost, matchesQuery, nameRank, normalizeSearch, rankByName, snippet,
} from '../src/services/search/searchCore';
import { searchAllMessages, searchableChats } from '../src/services/search/globalSearch';
import { threadIndexRows } from '../src/services/search/threadRows';
import {
  clearSearchIndex, readIndex, reconcileIndex, removeFromIndex, upsertIndex,
} from '../src/services/search/searchIndexStore';
import { highlightParts, searchIndex, type IndexedMessage } from '../src/services/v2/interactiveCore';

const msg = (id: string, text: string, at = Number(id), kind: IndexedMessage['kind'] = 'text'): IndexedMessage => ({ id, sender: 'a', text, at, kind });
const marked = (text: string, q: string) => findRanges(text, q).map(([s, e]) => text.slice(s, e));

describe('matching', () => {
  it('ignores case, spacing and word order', () => {
    expect(matchesQuery('Friday  reunion PLAN', 'plan friday')).toBe(true);
    expect(matchesQuery('Friday reunion', 'friday picnic')).toBe(false);
    expect(matchesQuery('anything', '   ')).toBe(false);
  });
  it('matches Bangla, however the letters were typed', () => {
    // Precomposed য় (U+09DF) and য + nukta are the same letter.
    expect(matchesQuery('কোথা\u09df যাবে', 'কোথা\u09af\u09bc')).toBe(true);
    // ো as one sign or as its two halves.
    expect(matchesQuery('ভাল\u09c7\u09be আছি', 'ভালো')).toBe(true);
    expect(matchesQuery('\u200cবাংলা', 'বাংলা')).toBe(true);
    expect(normalizeSearch('১২টা')).toBe('12টা');
  });
  it('highlights the original characters', () => {
    expect(marked('Hello World', 'WORLD')).toEqual(['World']);
    expect(marked('আজ ভাল\u09c7\u09be আছি', 'ভালো')).toEqual(['ভাল\u09c7\u09be']);
    expect(marked('দাম ৫০০ টাকা', '500')).toEqual(['৫০০']);
    expect(marked('plan a plan', 'plan')).toEqual(['plan', 'plan']);
    expect(highlightParts('বন্ধুরা', 'বন্ধু').map(p => p.text).join('')).toBe('বন্ধুরা');
    expect(highlightParts('abc', '')).toEqual([{ text: 'abc', match: false }]);
  });
  it('cuts long messages around the match', () => {
    const long = `${'word '.repeat(40)}needle end`;
    expect(snippet(long, 'needle').startsWith('…')).toBe(true);
    expect(snippet(long, 'needle')).toContain('needle');
  });
  it('ranks names: exact, prefix, word prefix, inside', () => {
    const names = ['Arafi Khan', 'Sadia Rafi', 'Rafi Ahmed', 'rafi', 'Nobody'];
    expect(rankByName(names, 'Rafi', n => n)).toEqual(['rafi', 'Rafi Ahmed', 'Sadia Rafi', 'Arafi Khan']);
    expect(nameRank('রাফি আহমেদ', 'আহমেদ রাফি')).toBe(2);
  });
  it('pulls links out of a message', () => {
    expect(extractLinks('see https://a.com/x, and www.b.org. (https://en.wikipedia.org/wiki/A_(b))')).toEqual([
      'https://a.com/x', 'https://www.b.org', 'https://en.wikipedia.org/wiki/A_(b)',
    ]);
    expect(linkHost('https://www.b.org/p?q=1')).toBe('b.org');
  });
});

describe('index', () => {
  beforeEach(() => clearSearchIndex());
  it('replaces edited text and drops deleted messages', () => {
    upsertIndex('1', [msg('1', 'old words')]);
    upsertIndex('1', [msg('1', 'new words')]);
    expect(searchIndex(readIndex('1'), 'old')).toHaveLength(0);
    expect(searchIndex(readIndex('1'), 'new')).toHaveLength(1);
    removeFromIndex('1', ['1']);
    expect(readIndex('1')).toHaveLength(0);
  });
  it('forgets what a fresh history page no longer returns', () => {
    upsertIndex('1', [msg('5', 'kept'), msg('6', 'unsent'), msg('2', 'older'), msg('9', 'just sent')]);
    reconcileIndex('1', ['5', '7'], { newest: true, oldest: false });
    expect(readIndex('1').map(m => m.id).sort()).toEqual(['2', '5', '9']);
    reconcileIndex('1', ['5'], { newest: false, oldest: true });
    expect(readIndex('1').map(m => m.id).sort()).toEqual(['5', '9']);
  });
});

describe('search across chats', () => {
  const chats = [{ id: '1', name: 'A' }, { id: '2', name: 'Hidden' }, { id: '3', name: 'Locked' }];
  const index: Record<string, IndexedMessage[]> = {
    '1': [msg('30', 'picnic friday'), msg('10', 'picnic old')],
    '2': [msg('40', 'picnic secret')],
    '3': [msg('50', 'picnic locked')],
  };
  const read = (id: string) => index[id] ?? [];
  it('never reads hidden or locked chats, newest first', () => {
    const open = searchableChats(chats, id => id === '2', id => id === '3');
    expect(searchAllMessages(open, 'Picnic', read).map(h => h.message.id)).toEqual(['30', '10']);
  });
  it('leaves out vanished messages and empty queries', () => {
    expect(searchAllMessages(chats.slice(0, 1), 'picnic', read, (_c, at) => at === 30)).toHaveLength(1);
    expect(searchAllMessages(chats, ' ', read)).toEqual([]);
  });
});

describe('rows from an open thread', () => {
  const base = { createdAt: new Date(5), user: { _id: 'u', name: 'N' } };
  it('indexes text, links, files and media; removes deleted; skips pending and placeholders', () => {
    const { rows, removed } = threadIndexRows([
      { ...base, _id: '1', text: 'go https://x.com' },
      { ...base, _id: '2', text: '', media: { type: 'video' } },
      { ...base, _id: '3', text: '📎 File · a.pdf', kind: 'file', kindMeta: { name: 'a.pdf' } },
      { ...base, _id: '4', text: 'gone', deleted: true },
      { ...base, _id: 'tmp', text: 'sending', pending: true },
      { ...base, _id: '5', text: '🔒 Decrypting…' },
    ] as any);
    expect(rows.map(r => [r.id, r.kind, r.text])).toEqual([['1', 'link', 'go https://x.com'], ['2', 'photo', ''], ['3', 'file', 'a.pdf']]);
    expect(removed).toEqual(['4']);
  });
});

import { recordPick, slotOf, suggestReplies, type Usage } from '../src/services/v2/quickSuggest';
import { DEFAULT_QUICK_REPLIES, migrateQuickReplies } from '../src/services/v2/interactiveCore';
import { translations } from '../src/i18n/translations';

// 2026-12-24 is a Thursday, 2026-12-25 a Friday.
const at = (h: number, m = 0, day = 24) => new Date(2026, 11, day, h, m);
const ask = (now: Date, o: { own?: string[]; usage?: Usage; lang?: 'en' | 'bn' } = {}) =>
  suggestReplies({ now, lang: o.lang ?? 'en', own: o.own ?? [], usage: o.usage ?? {} });
const ids = (...a: Parameters<typeof ask>) => ask(...a).map(s => s.id);

describe('quick reply suggestions', () => {
  it('has something for every half hour of every day, never more than one prayer', () => {
    for (let day = 21; day <= 27; day++) {
      for (let m = 0; m < 1440; m += 30) {
        const got = ids(at(0, m, day));
        expect(got.length).toBeGreaterThanOrEqual(3);
        expect(got.filter(i => i === 'prayer').length).toBeLessThanOrEqual(1);
      }
    }
    expect([slotOf(at(2)), slotOf(at(5)), slotOf(at(23, 30))]).toEqual(['late', 'dawn', 'late']);
  });

  it('shows prayer only around prayer hours, last while never used', () => {
    expect(ids(at(10, 30))).not.toContain('prayer');
    expect(ids(at(13)).at(-1)).toBe('prayer');
  });

  it('moves a used prayer line up', () => {
    let usage: Usage = {};
    for (let i = 0; i < 5; i++) usage = recordPick(usage, DEFAULT_QUICK_REPLIES[0], at(13));
    expect(ids(at(13), { usage })[0]).toBe('prayer');
  });

  it('uses Jumma wording on Friday midday', () => {
    expect(ask(at(12, 30, 25)).find(s => s.id === 'prayer')?.text).toContain('Jumma');
    expect(ids(at(10, 30, 25))).toContain('jumma_greet');
    expect(ids(at(10, 30, 24))).not.toContain('jumma_greet');
  });

  it('does not repeat the user’s own replies, in any language', () => {
    const got = ids(at(13), { own: DEFAULT_QUICK_REPLIES });
    expect(got).not.toContain('prayer');
    expect(got).not.toContain('busy');
  });

  it('learns what is picked at an hour, and records no free text', () => {
    let usage: Usage = {};
    expect(recordPick(usage, 'my secret line', at(9))).toBe(usage);
    for (let i = 0; i < 3; i++) usage = recordPick(usage, 'Good night', at(9));
    expect(ids(at(9), { usage })).toContain('good_night');
    expect(Object.keys(usage)).toEqual(['good_night']);
  });

  it('follows the app language', () => {
    expect(ask(at(8), { lang: 'bn' }).every(s => /[ঀ-৿]/.test(s.text))).toBe(true);
    expect(ask(at(8)).every(s => !/[ঀ-৿]/.test(s.text))).toBe(true);
  });
});

describe('old namaz default', () => {
  const old = 'Namaz porchhi, pore call dibo';
  it('is replaced only when untouched', () => {
    expect(migrateQuickReplies(['a', old])).toEqual(['a', 'Ekhon namaz porbo, pore call dibo']);
    expect(migrateQuickReplies([`${old}!`])).toEqual([`${old}!`]);
    expect(migrateQuickReplies([old, DEFAULT_QUICK_REPLIES[0]])).toEqual([DEFAULT_QUICK_REPLIES[0]]);
  });
});

it('has the same new strings in English and Bangla', () => {
  const { en, bn } = translations as any;
  expect(Object.keys(bn.pcs)).toEqual(Object.keys(en.pcs));
  expect(Object.keys(bn.qr)).toEqual(Object.keys(en.qr));
  expect(en.we_all_chats).toBe('Word effects · All Chats');
});

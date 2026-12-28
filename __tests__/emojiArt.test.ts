import { DRAWN, emojiSvg } from '../src/components/emoji/art';
import { EMOJI_LARGE, EMOJI_PICTURES } from '../src/components/emoji/pictures';
import { EMOJI_CATEGORIES, applySkinTone, canTone } from '../src/services/v2/expression';
import { emojiUnits } from '../src/utils/emoji';

const mockStore = new Map<string, string>();
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({ getString: (k: string) => mockStore.get(k), set: (k: string, v: string) => mockStore.set(k, v), remove: (k: string) => mockStore.delete(k) }),
}));

const named = (n: string) => EMOJI_CATEGORIES.find(c => c.name === n)!.items;

test('every emoji in the panel has a picture in both sizes, so a page never mixes two styles', () => {
  for (const i of EMOJI_CATEGORIES.flatMap(c => c.items)) {
    const e = i.e.replace(/\uFE0F/g, '');
    expect([e, !!EMOJI_PICTURES[e], !!EMOJI_LARGE[e]]).toEqual([e, true, true]);
  }
});

test('every drawing has the small picture used inside text (run scripts/emoji-sheet.js after changing the set)', () => {
  for (const e of DRAWN) expect([e, !!EMOJI_PICTURES[e]]).toEqual([e, true]);
});

test('drawings are well formed', () => {
  for (const e of DRAWN) {
    const svg = emojiSvg(e)!;
    expect(svg).not.toMatch(/undefined|NaN/);
    const ids = new Set([...svg.matchAll(/id="(\w+)"/g)].map(m => m[1]));
    for (const m of svg.matchAll(/url\(#(\w+)\)/g)) expect([e, ids.has(m[1])]).toEqual([e, true]);
    expect((svg.match(/<g[ >]/g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length);
  }
});

test('anything else is left to the phone', () => {
  for (const e of ['🇫🇷', '🦄', '', 'constructor', '😀🏽']) expect(emojiSvg(e)).toBeNull();
});

test('skin tones apply to every hand, and can be changed again', () => {
  const three = '\u{1F3FD}';
  for (const i of named('Hands').filter(x => x.tone)) expect(applySkinTone(i.e, 3).endsWith(three)).toBe(true);
  expect(applySkinTone('👍\u{1F3FF}', 3)).toBe(`👍${three}`);
  expect(canTone('✌️')).toBe(true);
  expect(canTone('👍\u{1F3FF}')).toBe(true);
  expect(canTone('😀')).toBe(false);
  expect(emojiSvg('👍')).not.toBe(emojiSvg(`👍${three}`));
});

test('splits a run into single emoji', () => {
  expect(emojiUnits('😂 ❤️👍🏽🇧🇩')).toEqual(['😂', '❤️', '👍🏽', '🇧🇩']);
});

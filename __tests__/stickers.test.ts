import { HOPE_STICKERS, WORD_STICKERS, parseSticker, wordSticker } from '../src/services/v2/stickerWire';
import { hopeSvg } from '../src/components/stickers/art';
import { emojiSvg } from '../src/components/emoji/art';


test('every sticker is drawn by us, and reads as plain words in an older app', () => {
  for (const s of [...HOPE_STICKERS, ...WORD_STICKERS]) {
    const look = parseSticker(s)!;
    const svg = look.pose ? hopeSvg(look.pose) : emojiSvg(look.emoji!);
    expect([s, !!svg]).toEqual([s, true]);
    expect(svg).not.toMatch(/undefined|NaN/);
    expect(s.trim()).toBe(s); // sending trims the text; the ending has to survive that
    expect(s.replace(/\u2063/g, '')).toContain(look.word);
  }
  expect(new Set([...HOPE_STICKERS, ...WORD_STICKERS]).size).toBe(HOPE_STICKERS.length + WORD_STICKERS.length);
});

test('typed words are never turned into a sticker', () => {
  for (const t of ['👋 হাই!', 'হাই', '', null, '\u2063\u2063', `${'a'.repeat(60)}\u2063\u2063`, 'a\nb\u2063\u2063']) expect(parseSticker(t)).toBeNull();
});

test('a word from a server pack becomes a sticker with a steady colour', () => {
  const s = wordSticker(' জোস ');
  expect(parseSticker(s)).toEqual(parseSticker(s));
  expect(parseSticker(s)).toMatchObject({ word: 'জোস' });
});

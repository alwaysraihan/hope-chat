import { OLD_STICKERS, isPictureSticker, parseSticker, pictureSticker, starterWire } from '../src/services/v2/stickerWire';
import { hopeSvg } from '../src/components/stickers/art';
import { MOTIONS, stickerSvg } from '../src/components/stickers/kit';
import { STARTER } from '../src/components/stickers/starterPacks';
import { STICKER_PICTURES } from '../src/components/stickers/pictures';
import { emojiSvg } from '../src/components/emoji/art';

const all = STARTER.flatMap(p => p.stickers);

test('five packs of twelve, each with its picture, reading as plain words in an older app', () => {
  expect(STARTER.map(p => p.stickers.length)).toEqual([12, 12, 12, 12, 12]);
  for (const s of all) {
    const wire = starterWire(s);
    expect(parseSticker(wire)).toMatchObject({ picture: s.id, word: s.word });
    expect([s.id, !!STICKER_PICTURES[s.id]]).toEqual([s.id, true]);
    expect(wire.trim()).toBe(wire); // sending trims the text; the ending has to survive that
    const svg = stickerSvg(s);
    expect(svg).not.toMatch(/undefined|NaN/);
    for (const e of [s.prop, s.around]) if (e) expect([s.id, e, !!emojiSvg(e)]).toEqual([s.id, e, true]);
  }
  expect(new Set(all.map(starterWire)).size).toBe(60);
});

test('stickers sent before the picture packs still draw', () => {
  for (const s of OLD_STICKERS) {
    const look = parseSticker(s)!;
    expect([s, !!(look.picture ?? (look.pose ? hopeSvg(look.pose) : emojiSvg(look.emoji!)))]).toEqual([s, true]);
  }
});

test('a server sticker is a picture on our own host, with a movement we know', () => {
  const url = 'https://cdn.hopenity.com/stickers/12/abc.png';
  for (const m of MOTIONS) expect(parseSticker(pictureSticker(url, m))).toMatchObject({ url, motion: m });
  expect(pictureSticker(`${url}?v=2`, 'explode')).toBe(`${url}?sticker=none`);
  expect(parseSticker(`${url}?sticker=explode`)).toMatchObject({ motion: 'none' });
  for (const bad of ['http://cdn.hopenity.com/stickers/a.png', 'https://evil.test/stickers/a.png', 'https://cdn.hopenity.com/uploads/a.png', 'https://cdn.hopenity.com.evil.test/stickers/a.png', null]) expect(pictureSticker(bad, 'beat')).toBeNull();
  // A photo message, or a link inside a sentence, stays what it is.
  for (const t of [url, `see ${url}?sticker=beat`]) expect(isPictureSticker(t)).toBe(false);
});

test('typed words are never turned into a sticker', () => {
  for (const t of ['👋 হাই!', 'হাই', '', null, '\u2063\u2063', `${'a'.repeat(60)}\u2063\u2063`, 'a\nb\u2063\u2063']) expect(parseSticker(t)).toBeNull();
});

test('a word sticker from an older server pack keeps with a steady colour', () => {
  const s = 'নতুন\u2063\u2063';
  expect(parseSticker(s)).toEqual(parseSticker(s));
  expect(parseSticker(s)).toMatchObject({ word: 'নতুন' });
});

test('svg text from the builder cannot carry markup', () => {
  expect(stickerSvg({ ...all[0], word: '<a>"&' })).toContain('&lt;a&gt;&quot;&amp;');
});

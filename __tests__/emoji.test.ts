import { emojiOnlyCount, jumboEmojiSize, splitEmoji } from '../src/utils/emoji';

describe('emoji', () => {
  it('counts ZWJ families, skin tones, flags, keycaps and tag flags as one each', () => {
    for (const e of ['👨‍👩‍👧‍👦', '👍🏽', '🇧🇩', '1️⃣', '❤️', '❤️‍🔥', '🏳️‍🌈', '🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}', '🤦🏻‍♂️']) {
      expect([e, emojiOnlyCount(e)]).toEqual([e, 1]);
    }
    expect(emojiOnlyCount('😂 😂\n🇧🇩')).toBe(3);
  });

  it('counts only emoji-only text and sizes the jumbo glyphs', () => {
    expect(emojiOnlyCount('😀😀😀')).toBe(3);
    expect(emojiOnlyCount('😀😀😀😀')).toBe(4);
    for (const t of ['hi 😀', '123', '#', '©', '™', '', '   ']) expect(emojiOnlyCount(t)).toBe(0);
    expect([1, 2, 3].map(jumboEmojiSize)).toEqual([48, 40, 32]);
  });

  it('splits mixed text into runs without losing characters', () => {
    const text = 'ভালো 👍🏽🔥 ok © 2️⃣';
    const runs = splitEmoji(text);
    expect(runs.map(r => r.text).join('')).toBe(text);
    expect(runs.filter(r => r.emoji).map(r => r.text)).toEqual(['👍🏽🔥', '2️⃣']);
  });
});

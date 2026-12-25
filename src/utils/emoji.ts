/**
 * Emoji detection for message text. Hermes has no Intl.Segmenter, so one "emoji" is matched
 * with a regex: flags, keycaps, skin tones, tag flags and ZWJ sequences each count once.
 * Symbols that default to text style (©, ™, ☺ without U+FE0F) stay plain text.
 */

/** Inline emoji size relative to the text around them. */
export const INLINE_EMOJI_SCALE = 1.18;

const MODIFIER = '\\p{Emoji_Modifier}';
const FIRST =
  '(?:\\p{Emoji_Presentation}|\\p{Extended_Pictographic}(?=\\uFE0F|\\u200D|' + MODIFIER + '))' +
  '\\uFE0F?(?:' + MODIFIER + ')?';
const JOINED = '(?:\\u200D\\p{Extended_Pictographic}\\uFE0F?(?:' + MODIFIER + ')?)*';
const UNIT = [
  '\\p{Regional_Indicator}{2}',
  '[#*0-9]\\uFE0F?\\u20E3',
  '\\u{1F3F4}[\\u{E0020}-\\u{E007E}]+\\u{E007F}',
  FIRST + JOINED,
].join('|');

// Built on first use; an engine without Unicode property escapes gets "no emoji".
let cached: RegExp | null | undefined;
function emojiRe(): RegExp | null {
  if (cached === undefined) {
    try {
      cached = new RegExp(`(?:${UNIT})`, 'gu');
    } catch {
      cached = null;
    }
  }
  return cached;
}

export type EmojiRun = { text: string; emoji: boolean };

/** Splits text into plain and emoji runs; neighbouring emoji share one run. */
export function splitEmoji(text: string): EmojiRun[] {
  const re = emojiRe();
  if (!re || !text) return text ? [{ text, emoji: false }] : [];
  const out: EmojiRun[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    const prev = out[out.length - 1];
    if (start === last && prev?.emoji) prev.text += m[0];
    else {
      if (start > last) out.push({ text: text.slice(last, start), emoji: false });
      out.push({ text: m[0], emoji: true });
    }
    last = start + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), emoji: false });
  return out;
}

export const hasEmoji = (text: string): boolean => splitEmoji(text).some(r => r.emoji);

/** How many emoji an emoji-only message holds (spaces allowed). 0 when there is any other text. */
export function emojiOnlyCount(text: string | null | undefined): number {
  const re = emojiRe();
  const t = (text ?? '').replace(/\s+/g, '');
  if (!re || !t) return 0;
  return t.replace(re, '') === '' ? (t.match(re) ?? []).length : 0;
}

/** The single emoji in a text, in order. */
export const emojiUnits = (text: string): string[] => { const re = emojiRe(); return re ? text.match(re) ?? [] : []; };

/** Jumbo size for a 1–3 emoji message. */
export const jumboEmojiSize = (count: number): number => (count <= 1 ? 48 : count === 2 ? 40 : 32);

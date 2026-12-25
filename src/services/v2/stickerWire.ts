/**
 * A sticker travels as its words plus an invisible ending. This version draws it; older apps and notifications simply
 * read "👋 হাই!". Nothing else about the message changes.
 */
const MARK = '\u2063\u2063';

export type HopePose =
  | 'hi' | 'love' | 'haha' | 'sad' | 'angry' | 'wow' | 'thanks' | 'sorry' | 'night' | 'birthday' | 'tea' | 'ok' | 'congrats' | 'eid' | 'miss' | 'bye';
export type StickerLook = { word: string; color: string; pose?: HopePose; emoji?: string };

const hope = (pose: HopePose, emoji: string, word: string, color: string) => ({ pose, emoji, word, color });
const HOPE = [
  hope('hi', '👋', 'হাই!', '#FF4E8C'),
  hope('love', '❤️', 'ভালোবাসি', '#E3123A'),
  hope('haha', '😂', 'হাহাহা', '#F57A0F'),
  hope('thanks', '🙏', 'ধন্যবাদ', '#1FA547'),
  hope('ok', '👍', 'ঠিক আছে', '#1E74E8'),
  hope('tea', '☕', 'চা খাবে?', '#8A5A2B'),
  hope('wow', '😮', 'ওয়াও!', '#8440DE'),
  hope('sorry', '🥺', 'সরি', '#1E74E8'),
  hope('sad', '😢', 'মন খারাপ', '#4A6FA5'),
  hope('angry', '😡', 'রাগ করেছি', '#C9201F'),
  hope('miss', '💭', 'মিস ইউ', '#FF4E8C'),
  hope('night', '🌙', 'শুভ রাত্রি', '#4B3FA8'),
  hope('birthday', '🎂', 'শুভ জন্মদিন', '#FF4E8C'),
  hope('congrats', '🎉', 'অভিনন্দন', '#F57A0F'),
  hope('eid', '🌙', 'ঈদ মোবারক', '#1FA547'),
  hope('bye', '👋', 'বাই বাই', '#8440DE'),
];
const WORDS: [string, string, string][] = [
  ['🤩', 'জোস', '#FF4E8C'], ['🤯', 'অস্থির', '#7C5CFF'], ['💯', 'সেরা', '#E3123A'], ['😅', 'উফ!', '#F57A0F'],
  ['🤔', 'কী খবর?', '#1E74E8'], ['😍', 'আরে বাহ!', '#FF4E8C'], ['😡', 'ধুর!', '#C9201F'], ['😎', 'প্যারা নাই', '#1E1F27'],
  ['🥰', 'ভাই ভাই', '#1FA547'], ['🤣', 'হাসতে হাসতে শেষ', '#F57A0F'], ['😴', 'ঘুম পাচ্ছে', '#4B3FA8'], ['🤭', 'কাউকে বলো না', '#8440DE'],
];

export const HOPE_STICKERS = HOPE.map(s => `${s.emoji} ${s.word}${MARK}`);
export const WORD_STICKERS = WORDS.map(([e, w]) => `${e} ${w}${MARK}`);

const LOOKS = new Map<string, StickerLook>([
  ...HOPE.map((s, i): [string, StickerLook] => [HOPE_STICKERS[i], { pose: s.pose, word: s.word, color: s.color }]),
  ...WORDS.map(([emoji, word, color], i): [string, StickerLook] => [WORD_STICKERS[i], { emoji, word, color }]),
]);

const COLORS = ['#FF4E8C', '#F57A0F', '#7C5CFF', '#1E74E8', '#1FA547', '#E3123A'];
const MAX = 40;

/** Words from a pack on the server, made into a sticker. */
export const wordSticker = (text: string): string => `${text.trim()}${MARK}`;

/** How to draw this message as a sticker, or null for ordinary text. */
export function parseSticker(text: unknown): StickerLook | null {
  if (typeof text !== 'string' || !text.endsWith(MARK)) return null;
  const known = LOOKS.get(text.trim());
  if (known) return known;
  const word = text.slice(0, -MARK.length).trim();
  if (!word || word.length > MAX || word.includes('\n')) return null;
  return { word, color: COLORS[[...word].reduce((n, ch) => n + ch.codePointAt(0)!, 0) % COLORS.length] };
}

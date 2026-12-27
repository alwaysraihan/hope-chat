import { STARTER } from '../../components/stickers/starterPacks';
import { MOTIONS } from '../../components/stickers/kit';

/**
 * How a sticker travels. The app's own go as their words plus an invisible ending, so an older app and a notification
 * simply read "👋 হাই!". One from the server goes as its picture's address, which an older app shows as a photo.
 */
const MARK = '\u2063\u2063';

export type HopePose =
  | 'hi' | 'love' | 'haha' | 'sad' | 'angry' | 'wow' | 'thanks' | 'sorry' | 'night' | 'birthday' | 'tea' | 'ok' | 'congrats' | 'eid' | 'miss' | 'bye';
export type StickerMotion = (typeof MOTIONS)[number];
export type StickerLook = {
  word: string;
  color: string;
  motion?: StickerMotion;
  /** One of the app's own pictures (components/stickers/pictures). */
  picture?: string;
  /** A picture on our server. */
  url?: string;
  /** Older stickers, drawn as they were. */
  pose?: HopePose;
  emoji?: string;
};

/** The words of one of the app's own stickers. */
export const starterWire = (s: { emoji: string; word?: string }): string => `${s.emoji} ${s.word}${MARK}`;

/* Sent before the picture packs: still drawn in old chats, no longer offered. */
const OLD_HOPE: [HopePose, string, string, string][] = [
  ['hi', '👋', 'হাই!', '#FF4E8C'], ['love', '❤️', 'ভালোবাসি', '#E3123A'], ['haha', '😂', 'হাহাহা', '#F57A0F'], ['thanks', '🙏', 'ধন্যবাদ', '#1FA547'],
  ['ok', '👍', 'ঠিক আছে', '#1E74E8'], ['tea', '☕', 'চা খাবে?', '#8A5A2B'], ['wow', '😮', 'ওয়াও!', '#8440DE'], ['sorry', '🥺', 'সরি', '#1E74E8'],
  ['sad', '😢', 'মন খারাপ', '#4A6FA5'], ['angry', '😡', 'রাগ করেছি', '#C9201F'], ['miss', '💭', 'মিস ইউ', '#FF4E8C'], ['night', '🌙', 'শুভ রাত্রি', '#4B3FA8'],
  ['birthday', '🎂', 'শুভ জন্মদিন', '#FF4E8C'], ['congrats', '🎉', 'অভিনন্দন', '#F57A0F'], ['eid', '🌙', 'ঈদ মোবারক', '#1FA547'], ['bye', '👋', 'বাই বাই', '#8440DE'],
];
const OLD_WORDS: [string, string, string][] = [
  ['🤩', 'জোস', '#FF4E8C'], ['🤯', 'অস্থির', '#7C5CFF'], ['💯', 'সেরা', '#E3123A'], ['😅', 'উফ!', '#F57A0F'],
  ['🤔', 'কী খবর?', '#1E74E8'], ['😍', 'আরে বাহ!', '#FF4E8C'], ['😡', 'ধুর!', '#C9201F'], ['😎', 'প্যারা নাই', '#1E1F27'],
  ['🥰', 'ভাই ভাই', '#1FA547'], ['🤣', 'হাসতে হাসতে শেষ', '#F57A0F'], ['😴', 'ঘুম পাচ্ছে', '#4B3FA8'], ['🤭', 'কাউকে বলো না', '#8440DE'],
];
export const OLD_STICKERS = [...OLD_HOPE.map(([, emoji, word]) => starterWire({ emoji, word })), ...OLD_WORDS.map(([emoji, word]) => starterWire({ emoji, word }))];

const LOOKS = new Map<string, StickerLook>([
  ...OLD_WORDS.map(([emoji, word, color]): [string, StickerLook] => [starterWire({ emoji, word }), { emoji, word, color }]),
  ...OLD_HOPE.map(([pose, emoji, word, color]): [string, StickerLook] => [starterWire({ emoji, word }), { pose, word, color }]),
  // The new pictures come last, so an old sticker with the same words gets its new picture.
  ...STARTER.flatMap(p => p.stickers.map((s): [string, StickerLook] => [starterWire(s), { picture: s.id, word: s.word ?? '', color: s.wordColor ?? '#FF4E8C', motion: s.motion }])),
]);

const COLORS = ['#FF4E8C', '#F57A0F', '#7C5CFF', '#1E74E8', '#1FA547', '#E3123A'];
const MAX = 40;

/** Only our own picture host counts: a message must not be able to load a picture from anywhere else as a sticker. */
const PICTURE_RE = /^(https:\/\/cdn\.hopenity\.com\/stickers\/[\w./-]+\.(?:png|webp))\?sticker=([a-z]+)$/;
export function pictureSticker(url: unknown, motion: unknown): string | null {
  if (typeof url !== 'string') return null;
  const text = `${url.split(/[?#]/)[0]}?sticker=${(MOTIONS as readonly unknown[]).includes(motion) ? motion : 'none'}`;
  return PICTURE_RE.test(text) ? text : null;
}
export const isPictureSticker = (text: unknown): boolean => typeof text === 'string' && PICTURE_RE.test(text.trim());

/** How to draw this message as a sticker, or null for ordinary text. */
export function parseSticker(text: unknown): StickerLook | null {
  if (typeof text !== 'string') return null;
  const m = PICTURE_RE.exec(text.trim());
  if (m) return { url: m[1], word: '', color: COLORS[0], motion: (MOTIONS as readonly string[]).includes(m[2]) ? (m[2] as StickerMotion) : 'none' };
  if (!text.endsWith(MARK)) return null;
  const known = LOOKS.get(text.trim());
  if (known) return known;
  // Words from an older pack on the server.
  const word = text.slice(0, -MARK.length).trim();
  if (!word || word.length > MAX || word.includes('\n')) return null;
  return { word, color: COLORS[[...word].reduce((n, ch) => n + ch.codePointAt(0)!, 0) % COLORS.length] };
}

import { emojiOnlyCount } from '../../utils/emoji';
import { buildGifText } from './gifWire';
import { HOPE_STICKERS, WORD_STICKERS, wordSticker } from './stickerWire';
import { createMMKV, type MMKV } from 'react-native-mmkv';
import { v2Request } from './v2Http';
import { getThemePreviews, type ThemePreview } from './chatInfo';

/**
 * Adapter for HopeChat 2.0 Phase 5 (themes, emoji, stickers, GIFs and effects).
 * Screens and expression components import ONLY from here for this data.
 * Emoji search runs on the device (static keyword index, backend guide section 14).
 */

/* ───────── Emoji with Bangla / romanised search ───────── */

export type EmojiItem = { e: string; k: string; tone?: boolean };
export type EmojiCategory = { name: string; icon: string; items: EmojiItem[] };

const E = (e: string, k: string, tone = false): EmojiItem => ({ e, k, tone });

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  { name: 'Smileys', icon: '😀', items: [
    E('😀', 'grin smile hasi হাসি'), E('😂', 'laugh haha lol হাহা হাসি hashi'), E('🤣', 'rofl laugh haha হাহা হাসি hashi'),
    E('😊', 'happy blush khushi খুশি'), E('🥹', 'touched emotional মন ভরে গেল mon'), E('😍', 'love heart eyes ভালোবাসা bhalobasa'),
    E('🥰', 'love care আদর ador'), E('😘', 'kiss চুমু chumu'), E('😋', 'yummy মজা moja tasty'), E('😎', 'cool কুল'),
    E('🤔', 'think ভাবছি bhabchi hmm'), E('🤭', 'oops giggle লজ্জা lojja'), E('😴', 'sleep ঘুম ghum'), E('😭', 'cry কান্না kanna sob'),
    E('😢', 'sad cry মন খারাপ mon kharap'), E('😡', 'angry রাগ rag'), E('🤯', 'shocked mind blown অবাক obak'), E('😮', 'wow surprised অবাক obak'),
    E('😅', 'nervous relief হাসি'), E('🙃', 'silly upside down উল্টো'), E('😇', 'angel innocent'), E('🥳', 'party celebrate উৎসব utshob'),
    E('🤩', 'star struck amazing অস্থির osthir'), E('😁', 'beam grin হাসি'), E('😆', 'laugh haha হাসি'), E('🫠', 'melt'), E('😳', 'flushed লজ্জা'),
    E('🤗', 'hug আলিঙ্গন alingon'), E('🫡', 'salute সালাম salam'), E('😷', 'sick mask অসুস্থ osustho'), E('🤒', 'fever জ্বর jor sick'), E('🥱', 'yawn tired ক্লান্ত'),
  ] },
  { name: 'Hands', icon: '👍', items: [
    E('👍', 'ok thumbs up ঠিক আছে thik accha like', true), E('👎', 'dislike thumbs down', true), E('👏', 'clap তালি tali', true),
    E('🙏', 'thanks ধন্যবাদ dhonnobad please pray', true), E('🤲', 'dua দোয়া pray', true), E('🤝', 'deal হাত handshake'),
    E('✌️', 'peace victory', true), E('👋', 'hello hi হাই salam wave', true), E('🫶', 'love hands ভালোবাসা', true),
    E('💪', 'strong muscle শক্তি', true), E('🤞', 'luck fingers crossed', true), E('👌', 'perfect ok', true), E('🤌', 'chef kiss pinched', true),
    E('✍️', 'write লেখা lekha', true), E('🫂', 'hug comfort', false), E('🤙', 'call me', true), E('👀', 'eyes look দেখা dekha'),
  ] },
  { name: 'Hearts', icon: '❤️', items: [
    E('❤️', 'love ভালোবাসা bhalobasa heart হৃদয় red'), E('🧡', 'orange heart'), E('💛', 'yellow heart'), E('💚', 'green heart সবুজ'),
    E('💙', 'blue heart'), E('💜', 'purple heart'), E('🩷', 'pink heart'), E('🖤', 'black heart'), E('💔', 'broken heart কষ্ট kosto'),
    E('❤️‍🔥', 'passion fire heart'), E('💕', 'two hearts love'), E('💖', 'sparkling heart'), E('💝', 'gift heart'), E('✨', 'sparkle ঝলমল jhalmal'),
    E('⭐', 'star তারা tara'), E('🌟', 'glow star'), E('🔥', 'fire আগুন agun hot'), E('💯', 'hundred perfect'),
  ] },
  { name: 'Food', icon: '🍛', items: [
    E('🍛', 'bhat ভাত biriyani বিরিয়ানি rice curry'), E('🐟', 'ilish ইলিশ fish মাছ mach'), E('🍵', 'cha চা tea'), E('☕', 'coffee কফি'),
    E('🥭', 'am আম mango'), E('🍬', 'mishti মিষ্টি sweet candy'), E('🍚', 'payesh পায়েস rice'), E('🌶️', 'jhal ঝাল spicy chili'),
    E('🍉', 'tormuj তরমুজ watermelon'), E('🍌', 'kola কলা banana'), E('🍎', 'apple আপেল'), E('🍕', 'pizza'), E('🍔', 'burger'), E('🍟', 'fries'),
    E('🥟', 'fuchka ফুচকা samosa'), E('🍰', 'cake কেক'), E('🍦', 'ice cream আইসক্রিম'), E('🥛', 'milk দুধ dudh'), E('🥚', 'egg ডিম dim'),
  ] },
  { name: 'Celebrate', icon: '🎉', items: [
    E('🎂', 'birthday জন্মদিন jonmodin keik cake'), E('🎉', 'party উৎসব confetti congratulations অভিনন্দন'), E('🎈', 'balloon বেলুন'),
    E('🌙', 'chand চাঁদ eid ঈদ moon'), E('🕌', 'mosque মসজিদ eid ঈদ'), E('🎁', 'gift উপহার upohar'), E('🪔', 'diya প্রদীপ'),
    E('🎊', 'confetti ball'), E('🏆', 'trophy win'), E('👑', 'crown রাজা'), E('🎶', 'music গান gaan'), E('🎆', 'fireworks আতশবাজি'), E('🎀', 'ribbon'),
  ] },
  { name: 'Nature', icon: '☔', items: [
    E('☔', 'brishti বৃষ্টি rain monsoon বর্ষা borsha'), E('🌧️', 'brishti বৃষ্টি rain'), E('🪷', 'shapla শাপলা lotus'), E('🌸', 'phul ফুল flower shiuli শিউলি'),
    E('🌺', 'hibiscus জবা joba flower'), E('🌾', 'dhan ধান paddy'), E('🐅', 'bagh বাঘ tiger sundarban'), E('🌳', 'gach গাছ tree'), E('☀️', 'roddur রোদ sun'),
    E('🌈', 'rainbow রংধনু rongdhonu'), E('🐶', 'dog কুকুর kukur'), E('🐱', 'cat বিড়াল biral'), E('🐐', 'goat ছাগল chagol eid'), E('🦋', 'butterfly প্রজাপতি'),
  ] },
  { name: 'Places', icon: '🛺', items: [
    E('🛺', 'rickshaw রিকশা auto cng'), E('🚌', 'bus বাস'), E('🚆', 'train ট্রেন rail'), E('🚤', 'boat নৌকা nouka launch'), E('🏏', 'cricket ক্রিকেট'),
    E('⚽', 'football ফুটবল'), E('🇧🇩', 'bangladesh বাংলাদেশ flag পতাকা'), E('🏠', 'bari বাড়ি home'), E('📚', 'boi বই books'), E('📱', 'phone ফোন fon'),
    E('✈️', 'plane বিমান biman'), E('🏫', 'school স্কুল'), E('💼', 'office অফিস work'),
  ] },
];

const TONES = ['', '\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];
export const SKIN_TONE_NAMES = ['Default yellow', 'Light', 'Medium light', 'Medium', 'Medium dark', 'Dark'];
export const SKIN_TONE_SWATCHES = ['#FFC83D', '#F7D7B5', '#E7B98F', '#C68E5E', '#8D5A38', '#4A2F1E'];

const TONEABLE = new Set(EMOJI_CATEGORIES.flatMap(c => c.items.filter(i => i.tone).map(i => i.e.replace(/\uFE0F/g, ''))));
/** Can this emoji, with or without a tone already on it, be shown in another one? */
export const canTone = (e: string): boolean => TONEABLE.has(e.replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, ''));

/** Applies a skin tone (0 = default) to an emoji that can take one. */
export function applySkinTone(e: string, tone: number): string {
  if (!tone || tone < 0 || tone >= TONES.length) return e;
  return e.replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, '') + TONES[tone];
}

const norm = (s: string) => s.normalize('NFC').toLowerCase().trim();

/**
 * Finds emoji whose keywords contain every typed word. Works with Bangla
 * ("হাসি"), English ("laugh") and romanised ("hashi"). Order is preserved.
 */
export function searchEmoji(query: string): EmojiItem[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out: EmojiItem[] = [];
  const seen = new Set<string>();
  for (const cat of EMOJI_CATEGORIES) {
    for (const it of cat.items) {
      if (seen.has(it.e)) continue;
      const hay = norm(`${it.e} ${it.k}`);
      if (words.every(w => hay.includes(w))) {
        seen.add(it.e);
        out.push(it);
      }
    }
  }
  return out;
}

/** What to try when a search misses. */
export const SEARCH_SUGGESTIONS = ['হাসি', 'ভালোবাসা', 'brishti', 'eid', 'love'];

/** 1–3 when the text is only that many emoji (spaces allowed): shown big with no bubble. Otherwise 0. */
export function bigEmojiCount(text: string | null | undefined): number {
  const n = emojiOnlyCount(text);
  return n <= 3 ? n : 0;
}
export const isBigEmoji = (text: string | null | undefined) => bigEmojiCount(text) > 0;

/* ───────── Local expression preferences ───────── */

export type ExpressionPrefs = {
  bigEmoji: boolean;
  effectsEnabled: boolean;
  wordEffectsEnabled: boolean;
  /** Preset phrase effects switched off by the user (preset id). */
  wordEffectsOff: string[];
  gifWifiOnly: boolean;
  animateStickers: boolean;
  skinTone: number;
  recents: string[];
};

export const DEFAULT_EXPRESSION_PREFS: ExpressionPrefs = {
  bigEmoji: true,
  effectsEnabled: true,
  wordEffectsEnabled: true,
  wordEffectsOff: ['love'],
  gifWifiOnly: true,
  animateStickers: true,
  skinTone: 0,
  recents: [],
};

let _store: MMKV | null = null;
const store = (): MMKV => {
  if (!_store) _store = createMMKV({ id: 'hopechat-expression' });
  return _store;
};
const PREFS_KEY = 'prefs';

// Stored on the device; mirrored to GET/PUT /api/v2/me/expression-prefs (see syncExpressionPrefs).
export function getExpressionPrefs(): ExpressionPrefs {
  try {
    const raw = store().getString(PREFS_KEY);
    return raw ? { ...DEFAULT_EXPRESSION_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_EXPRESSION_PREFS };
  } catch {
    return { ...DEFAULT_EXPRESSION_PREFS };
  }
}

export function setExpressionPrefs(patch: Partial<ExpressionPrefs>): ExpressionPrefs {
  const next = { ...getExpressionPrefs(), ...patch };
  try {
    store().set(PREFS_KEY, JSON.stringify(next));
  } catch {
    /* keep going: prefs are a nicety */
  }
  pushPrefs(next);
  return next;
}

let prefsRemote = true;
/** Local prefs -> the server body (guide section 14). `wordEffects` is keyed by preset id. Pure. */
export function prefsToServer(p: ExpressionPrefs): Record<string, unknown> {
  return {
    bigEmoji: p.bigEmoji,
    effectsEnabled: p.effectsEnabled,
    gifWifiOnly: p.gifWifiOnly,
    animateStickers: p.animateStickers,
    wordEffects: Object.fromEntries(WORD_PRESETS.map(w => [w.id, p.wordEffectsEnabled && !p.wordEffectsOff.includes(w.id)])),
  };
}
/** Server prefs -> a patch of local prefs. Unknown or mistyped fields are ignored. Pure. */
export function prefsFromServer(d: any): Partial<ExpressionPrefs> {
  if (!d || typeof d !== 'object') return {};
  const out: Partial<ExpressionPrefs> = {};
  for (const k of ['bigEmoji', 'effectsEnabled', 'gifWifiOnly', 'animateStickers'] as const) if (typeof d[k] === 'boolean') out[k] = d[k];
  if (d.wordEffects && typeof d.wordEffects === 'object') {
    out.wordEffectsOff = WORD_PRESETS.filter(w => d.wordEffects[w.id] === false).map(w => w.id);
  }
  return out;
}
function pushPrefs(p: ExpressionPrefs) {
  if (!prefsRemote) return;
  void v2Request('PUT', '/api/v2/me/expression-prefs', prefsToServer(p)).then(r => { if (r.unavailable) prefsRemote = false; });
}
/** GET /api/v2/me/expression-prefs: the server's values win. Resolves false when the server has none. */
export async function syncExpressionPrefs(): Promise<boolean> {
  const r = await v2Request('GET', '/api/v2/me/expression-prefs');
  if (!r.ok) { if (r.unavailable) prefsRemote = false; return false; }
  const patch = prefsFromServer(r.data);
  if (Object.keys(patch).length) {
    try { store().set(PREFS_KEY, JSON.stringify({ ...getExpressionPrefs(), ...patch })); } catch { /* ignore */ }
  }
  return true;
}

/** Most recent first, no duplicates, capped at 16. */
export function pushRecent(recents: string[], e: string, max = 16): string[] {
  return [e, ...recents.filter(x => x !== e)].slice(0, max);
}
export function addRecentEmoji(e: string): string[] {
  const next = pushRecent(getExpressionPrefs().recents, e);
  setExpressionPrefs({ recents: next });
  return next;
}

/* ───────── Send-with-effect and word effects ───────── */

export type EffectKey = 'slam' | 'gentle' | 'ink' | 'confetti' | 'hearts';
export type EffectDef = { key: EffectKey; name: string; blurb: string; emoji: string; kind: 'bubble' | 'screen' };

export const EFFECTS: EffectDef[] = [
  { key: 'slam', name: 'Slam', blurb: 'Lands hard, once', emoji: '💥', kind: 'bubble' },
  { key: 'gentle', name: 'Gentle', blurb: 'Arrives small and soft', emoji: '🌿', kind: 'bubble' },
  { key: 'ink', name: 'Invisible ink', blurb: 'Hidden until tapped', emoji: '🫥', kind: 'bubble' },
  { key: 'confetti', name: 'Confetti', blurb: 'Celebrate', emoji: '🎉', kind: 'screen' },
  { key: 'hearts', name: 'Hearts', blurb: 'Float up the screen', emoji: '❤️', kind: 'screen' },
];
const EFFECT_KEYS = EFFECTS.map(e => e.key as string);
/** Unknown effect names are treated as plain text, never executed (backend guide section 14). */
export function parseEffect(v: unknown): EffectKey | null {
  return typeof v === 'string' && EFFECT_KEYS.includes(v) ? (v as EffectKey) : null;
}

export type ScreenEffect = 'confetti' | 'hearts' | 'balloons' | 'eid' | 'petals';
export type WordPreset = { id: string; emoji: string; title: string; blurb: string; effect: ScreenEffect; words: string[] };

/** Warm words that trigger a screen effect, matched on the device. */
export const WORD_PRESETS: WordPreset[] = [
  { id: 'birthday', emoji: '🎈', title: 'Happy birthday · শুভ জন্মদিন', blurb: 'Balloons rise', effect: 'balloons', words: ['happy birthday', 'শুভ জন্মদিন'] },
  { id: 'eid', emoji: '🌙', title: 'Eid Mubarak · ঈদ মোবারক', blurb: 'Crescent and stars', effect: 'eid', words: ['eid mubarak', 'ঈদ মোবারক'] },
  { id: 'congrats', emoji: '🎉', title: 'Congratulations · অভিনন্দন', blurb: 'Confetti', effect: 'confetti', words: ['congratulations', 'অভিনন্দন'] },
  { id: 'boishakh', emoji: '🌸', title: 'Shubho Noboborsho · শুভ নববর্ষ', blurb: 'Petals fall', effect: 'petals', words: ['shubho noboborsho', 'শুভ নববর্ষ'] },
  { id: 'love', emoji: '❤️', title: 'I love you · ভালোবাসি', blurb: 'Hearts. Off by default', effect: 'hearts', words: ['i love you', 'ভালোবাসি'] },
];

/** The preset effect for a message, or null. Honours the master switch and per-phrase switches. */
export function matchWordPreset(text: string, prefs: Pick<ExpressionPrefs, 'wordEffectsEnabled' | 'wordEffectsOff'>): WordPreset | null {
  if (!prefs.wordEffectsEnabled) return null;
  const t = norm(text ?? '');
  if (!t) return null;
  return WORD_PRESETS.find(p => !prefs.wordEffectsOff.includes(p.id) && p.words.some(w => t.includes(norm(w)))) ?? null;
}

/* ───────── Themes ───────── */

export type ThemeGroup = 'Festival' | 'Bangla' | 'Nature' | 'Classic';
/** `wallpaper` is a built-in wallpaper id (see wallpapers.ts); the default theme has none. */
export type ThemeEntry = ThemePreview & { group: ThemeGroup; description: string; wallpaper?: string; /** Plays once when the theme is set. */ celebrate?: ScreenEffect };

const local = (id: number, group: ThemeGroup, name: string, wallpaper: string, bg: string, outgoing: string, description: string, more: { dark?: boolean; celebrate?: ScreenEffect } = {}): ThemeEntry => ({
  id, name, wallpaper, bg: [bg], outgoing, outgoingText: '#FFFFFF', description, group, celebrate: more.celebrate,
  incoming: more.dark ? '#23232C' : '#FFFFFF', incomingText: more.dark ? '#F4F4F6' : '#0E0F14',
});

/**
 * The order people see. Everyday looks come first, then the festivals, then the rest of Bangladesh.
 * Neighbours differ in colour, and light and dark take turns, so each swipe feels new. Ids are saved
 * in chats: move them here, never renumber them.
 */
export const THEME_ORDER = [
  1, 21, 2, 25, 22, 5, 14, 3, 11, 4, 23, // Default, Bhalobasha, Night, Biral, Space, Sunset, Jonaki, Ocean, Shiuli, Mint, City Night
  6, 7, 9, 15, // Boishakh, Eid, Falgun, Bijoy
  8, 18, 13, 17, 12, 10, 20, 24, 16, 19, // Shapla, Rickshaw Art, Kash Phul, Jamdani, Krishnachura, Monsoon, Chithi, Mountains, Nakshi Kantha, Cha Bagan
];

/**
 * Gallery list. The server stores the id as text and shares it with everyone in the chat; an app that
 * does not know an id shows the plain background. Every outgoing colour carries white text.
 * Comes back in THEME_ORDER.
 */
export function getThemeGallery(): ThemeEntry[] {
  const info: Record<number, [string, string | undefined]> = {
    1: ['The HopeChat pink. Follows light and dark.', undefined],
    2: ['A cat on the roof under a big moon.', 'moon-cat'],
    3: ['A sailboat on a calm Padma morning.', 'padma'],
    4: ['Soft green sprigs, light and quiet.', 'mint'],
    5: ['Warm peach to rose at the end of the day.', 'sunset'],
  };
  const all = [
    ...getThemePreviews().map((t): ThemeEntry => ({ ...t, group: t.id === 3 || t.id === 5 ? 'Nature' : 'Classic', description: info[t.id]?.[0] ?? '', wallpaper: info[t.id]?.[1] })),
    local(6, 'Festival', 'Boishakh', 'boishakh', '#FFF1DF', '#B3142D', 'Alpona, an owl mask and paper pennants.', { celebrate: 'confetti' }),
    local(7, 'Festival', 'Eid', 'eid', '#0F4A42', '#12805F', 'Golden lanterns over a quiet mosque.', { dark: true, celebrate: 'eid' }),
    local(9, 'Festival', 'Falgun', 'falgun', '#FFEBB0', '#C2410C', 'Marigold garlands for spring.', { celebrate: 'petals' }),
    local(15, 'Festival', 'Bijoy', 'bijoy', '#0B6B47', '#C62839', 'The Martyrs’ Memorial against a red sun.', { dark: true, celebrate: 'confetti' }),
    local(21, 'Classic', 'Bhalobasha', 'cuddle', '#FFE9DC', '#FF4E8C', 'Two cats close together under bagan bilash.', { celebrate: 'hearts' }),
    local(16, 'Bangla', 'Nakshi Kantha', 'nakshi', '#FBF4E8', '#A32740', 'Lotus and fish in running stitch.'),
    local(17, 'Bangla', 'Jamdani', 'jamdani', '#1D2A52', '#4A5FC1', 'Midnight cloth with a golden border.', { dark: true }),
    local(18, 'Bangla', 'Rickshaw Art', 'rickshaw', '#12665F', '#B4501A', 'Bold painted flowers from the back of a rickshaw.', { dark: true }),
    local(20, 'Bangla', 'Chithi', 'chithi', '#FBF3E4', '#8A4B2A', 'Letter paper with little drawings.'),
    local(8, 'Nature', 'Shapla', 'shapla', '#CDE8DD', '#0F766E', 'Water lilies on a still pond.'),
    local(10, 'Nature', 'Monsoon', 'monsoon', '#40566B', '#1273A8', 'Kadam flowers in the soft rain.', { dark: true }),
    local(11, 'Nature', 'Shiuli', 'shiuli', '#FFE0E9', '#FF4E8C', 'Autumn shiuli scattered on pink.', { celebrate: 'petals' }),
    local(12, 'Nature', 'Krishnachura', 'krishnachura', '#FFEBDD', '#C8321C', 'Flame-red blossoms of early summer.', { celebrate: 'petals' }),
    local(13, 'Nature', 'Kash Phul', 'kash', '#BFE0F8', '#1D64A8', 'White kash under a clear autumn sky.'),
    local(14, 'Nature', 'Jonaki', 'jonaki', '#12394B', '#1F7A5C', 'Fireflies over a sleeping village.', { dark: true }),
    local(19, 'Nature', 'Cha Bagan', 'cha', '#EAF6E6', '#3B6E2C', 'Morning light on the tea hills of Sylhet.'),
    local(24, 'Nature', 'Mountains', 'mountains', '#C9DDEE', '#2F5F8F', 'Snow peaks and pine woods at dawn.'),
    local(25, 'Classic', 'Biral', 'biral', '#FFF7EE', '#BC5357', 'Sleepy cats, flowers and yarn.'),
    local(22, 'Classic', 'Space', 'star-cats', '#101C44', '#3565D8', 'Two cats watching the Milky Way.', { dark: true }),
    local(23, 'Classic', 'City Night', 'city', '#33306B', '#9C3F7E', 'Lit windows after dark.', { dark: true }),
  ];
  const place = (id: number) => { const i = THEME_ORDER.indexOf(id); return i < 0 ? THEME_ORDER.length : i; };
  return all.sort((a, b) => place(a.id) - place(b.id));
}

export const THEME_FILTERS: Array<'All' | ThemeGroup> = ['All', 'Classic', 'Nature', 'Bangla', 'Festival'];
export function filterThemes(list: ThemeEntry[], group: 'All' | ThemeGroup): ThemeEntry[] {
  return group === 'All' ? list : list.filter(t => t.group === group);
}

/* ───────── Wallpaper settings (local) ───────── */

export type WallpaperSettings = { color: string | null; blur: number; dim: number; darkDim: number };
export const DEFAULT_WALLPAPER: WallpaperSettings = { color: null, blur: 0, dim: 10, darkDim: 30 };
export const WALLPAPER_COLORS = ['#FFE3C8', '#C9E6E1', '#D9F0FF', '#FFD6E4', '#E6DDFB', '#12121A', '#0B3B35', '#FFF3B0'];

// Kept on this phone. The chat reads them through wallpapers.ts.
export function getWallpaperSettings(chatId?: string): WallpaperSettings {
  try {
    const raw = store().getString(`wp:${chatId ?? 'global'}`);
    return raw ? { ...DEFAULT_WALLPAPER, ...JSON.parse(raw) } : { ...DEFAULT_WALLPAPER };
  } catch {
    return { ...DEFAULT_WALLPAPER };
  }
}
export function setWallpaperSettings(chatId: string | undefined, patch: Partial<WallpaperSettings>): WallpaperSettings {
  const next = { ...getWallpaperSettings(chatId), ...patch };
  try {
    store().set(`wp:${chatId ?? 'global'}`, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}
export const clampPct = (v: number, max = 100) => Math.max(0, Math.min(max, Math.round(v)));

/* ───────── Stickers and GIFs (real when the server answers; sample data only with mocks on) ───────── */

export type StickerPackInfo = { id: string; name: string; emoji: string; stickers: string[]; sizeMb: number; animated: boolean; category: 'Featured' | 'Bangla' | 'Festive' };

const CATEGORIES = ['Featured', 'Bangla', 'Festive'];
/** Server pack -> pack. Stickers without a text glyph cannot be shown here and are skipped; packs left empty are dropped. Pure. */
export function mapStickerPack(x: any): StickerPackInfo | null {
  if (!x || x.id == null) return null;
  const glyphs = (Array.isArray(x.stickers) ? x.stickers : [])
    .map((s: any) => (typeof s === 'string' ? s : s?.text ?? s?.glyph ?? s?.emoji))
    .filter((g: unknown): g is string => typeof g === 'string' && g.trim().length > 0)
    // Words are drawn as stickers here and in the chat; a lone emoji is already drawn large.
    .map((g: string) => (emojiOnlyCount(g) === 1 ? g : wordSticker(g)));
  if (!glyphs.length) return null;
  const size = Number(x.manifest?.size);
  return {
    id: String(x.id),
    name: String(x.name_bn && !x.name ? x.name_bn : x.name ?? 'Stickers'),
    emoji: glyphs[0],
    stickers: glyphs,
    sizeMb: Number.isFinite(size) && size > 0 ? Math.round((size / 1e6) * 10) / 10 : 0,
    animated: x.manifest?.format === 'lottie',
    category: CATEGORIES.includes(x.category) ? x.category : 'Featured',
  };
}

let packCache: StickerPackInfo[] | null = null;
/** GET /api/v1/stickers (+ GET /api/v2/me/sticker-packs for installed ids). Resolves true when the server answered. */
export async function refreshStickers(): Promise<boolean> {
  const r = await v2Request('GET', '/api/v1/stickers');
  if (!r.ok) return false;
  const rows = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.packs) ? r.data.packs : [];
  packCache = rows.map(mapStickerPack).filter(Boolean) as StickerPackInfo[];
  const mine = await v2Request('GET', '/api/v2/me/sticker-packs');
  const ids = Array.isArray(mine.data) ? mine.data : Array.isArray(mine.data?.packIds) ? mine.data.packIds : null;
  if (mine.ok && ids) { try { store().set('packs', JSON.stringify(ids.map(String))); } catch { /* ignore */ } }
  return true;
}

/** Drawn by the app itself, so there are always stickers: offline, on a new phone and before any server pack. */
const STARTER_PACKS: StickerPackInfo[] = [
  { id: 'hope', name: 'Hope', emoji: HOPE_STICKERS[0], stickers: HOPE_STICKERS, sizeMb: 0, animated: true, category: 'Featured' },
  { id: 'kotha', name: 'বাংলা কথা', emoji: WORD_STICKERS[0], stickers: WORD_STICKERS, sizeMb: 0, animated: true, category: 'Bangla' },
];
const STARTER_IDS = STARTER_PACKS.map(p => p.id);

export function getStickerPacks(): StickerPackInfo[] {
  if (packCache) return [...STARTER_PACKS, ...packCache];
  return STARTER_PACKS;
}

// Installed pack ids: kept on the device and mirrored to GET/PUT /api/v2/me/sticker-packs.
function addedPackIds(): string[] {
  try {
    const raw = store().getString('packs');
    if (raw) return (JSON.parse(raw) as string[]).filter(x => !STARTER_IDS.includes(x));
  } catch { /* fall through */ }
  return [];
}
/** The app's own packs are always there; the rest are the ones added from the store. */
export const getInstalledPackIds = (): string[] => [...STARTER_IDS, ...addedPackIds()];
export function setPackInstalled(id: string, on: boolean): string[] {
  const cur = addedPackIds().filter(x => x !== id);
  const next = on && !STARTER_IDS.includes(id) ? [...cur, id] : cur;
  try { store().set('packs', JSON.stringify(next)); } catch { /* ignore */ }
  if (packCache) void v2Request('PUT', '/api/v2/me/sticker-packs', { packIds: next });
  return [...STARTER_IDS, ...next];
}

/** `url` is the small picture for the list; `text` is what a message with this GIF carries. */
export type GifInfo = { id: string; title: string; color: string; url: string; text: string | null; ratio: number };

const GIF_COLORS = ['#FFD6A5', '#BDE3D6', '#FFC8DD', '#CDB4FF', '#FFAFCC', '#A2D2FF'];
/** Server GIF row -> tile. Rows without an image url are dropped. Pure. */
export function mapGif(x: any, i = 0): GifInfo | null {
  const url = x?.previewUrl ?? x?.preview ?? x?.url;
  if (!x || x.id == null || typeof url !== 'string' || !url) return null;
  const w = Number(x.width) || 0;
  const h = Number(x.height) || 0;
  return { id: String(x.id), title: String(x.title ?? 'GIF'), color: GIF_COLORS[i % GIF_COLORS.length], url, text: buildGifText(String(x.url ?? url), w, h), ratio: w && h ? Math.min(2, Math.max(0.6, w / h)) : 1 };
}

let gifsLive = false;
/** True once the server's GIF proxy answered. Without it there is no GIF tab. */
export const gifsAvailable = (): boolean => gifsLive;

/**
 * GET /api/v2/gifs/search?q= (or /trending when the query is empty). The server proxies the provider and never
 * receives the chat or user.
 */
export async function fetchGifs(query: string, cursor?: string): Promise<{ available: boolean; items: GifInfo[]; next?: string }> {
  const q = query.trim();
  const r = await v2Request('GET', (q ? `/api/v2/gifs/search?q=${encodeURIComponent(q)}` : '/api/v2/gifs/trending') + (cursor ? `${q ? '&' : '?'}cursor=${encodeURIComponent(cursor)}` : ''));
  if (r.ok) {
    gifsLive = true;
    const rows = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.items) ? r.data.items : Array.isArray(r.data?.results) ? r.data.results : [];
    const next = r.data?.nextCursor;
    return { available: true, items: rows.map((g: any, i: number) => mapGif(g, i)).filter(Boolean) as GifInfo[], next: next ? String(next) : undefined };
  }
  return { available: false, items: [] };
}


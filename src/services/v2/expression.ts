import { emojiOnlyCount } from '../../utils/emoji';
import { buildGifText } from './gifWire';
import { STARTER } from '../../components/stickers/starterPacks';
import { pictureSticker, starterWire } from './stickerWire';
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
    E('😃', 'happy smile hasi হাসি'), E('😄', 'laugh happy hasi হাসি'), E('🙂', 'smile ok হালকা হাসি'), E('☺️', 'blush lojja লজ্জা'), E('😉', 'wink চোখ টিপি'), E('😌', 'calm relief শান্তি shanti'), E('😏', 'smirk'), E('😒', 'annoyed biroktto বিরক্ত'), E('🙄', 'eye roll uff উফ'), E('😐', 'neutral'), E('😑', 'blank'), E('😬', 'awkward'), E('😔', 'sad mon kharap মন খারাপ'), E('😞', 'disappointed hotash হতাশ'), E('🥺', 'please pleading প্লিজ'), E('🥲', 'happy tears'), E('😓', 'tired klanto ক্লান্ত'), E('😩', 'tired uff উফ'), E('😤', 'angry huff রাগ'), E('😠', 'angry rag রাগ'), E('😱', 'scream fear bhoy ভয়'), E('😨', 'scared bhoy ভয়'), E('😜', 'joke moja মজা'), E('🤪', 'crazy pagol পাগল'), E('😝', 'tongue moja মজা'), E('🤫', 'quiet chup চুপ'), E('🤐', 'zip chup চুপ'), E('🥵', 'hot gorom গরম'), E('🥶', 'cold thanda ঠান্ডা'), E('🤢', 'sick bomi বমি'), E('🤓', 'nerd pora পড়া'), E('😈', 'naughty dushtu দুষ্টু'), E('👻', 'ghost bhoot ভূত'), E('💀', 'dead skull'), E('🤖', 'robot'),
  ] },
  { name: 'Hands', icon: '👍', items: [
    E('👍', 'ok thumbs up ঠিক আছে thik accha like', true), E('👎', 'dislike thumbs down', true), E('👏', 'clap তালি tali', true),
    E('🙏', 'thanks ধন্যবাদ dhonnobad please pray', true), E('🤲', 'dua দোয়া pray', true), E('🤝', 'deal হাত handshake'),
    E('✌️', 'peace victory', true), E('👋', 'hello hi হাই salam wave', true), E('🫶', 'love hands ভালোবাসা', true),
    E('💪', 'strong muscle শক্তি', true), E('🤞', 'luck fingers crossed', true), E('👌', 'perfect ok', true), E('🤌', 'chef kiss pinched', true),
    E('✍️', 'write লেখা lekha', true), E('🫂', 'hug comfort', false), E('🤙', 'call me', true), E('👀', 'eyes look দেখা dekha'),
    E('✊', 'fist'), E('👊', 'punch ghushi ঘুষি'), E('✋', 'stop hand haat হাত'), E('☝️', 'one point'), E('👆', 'up upore উপরে'), E('👇', 'down niche নিচে'), E('👉', 'right'), E('👈', 'left'),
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
    E('🌹', 'rose golap গোলাপ flower ফুল'),
  ] },
  { name: 'Places', icon: '🛺', items: [
    E('🛺', 'rickshaw রিকশা auto cng'), E('🚌', 'bus বাস'), E('🚆', 'train ট্রেন rail'), E('🚤', 'boat নৌকা nouka launch'), E('🏏', 'cricket ক্রিকেট'),
    E('⚽', 'football ফুটবল'), E('🇧🇩', 'bangladesh বাংলাদেশ flag পতাকা'), E('🏠', 'bari বাড়ি home'), E('📚', 'boi বই books'), E('📱', 'phone ফোন fon'),
    E('✈️', 'plane বিমান biman'), E('🏫', 'school স্কুল'), E('💼', 'office অফিস work'),
  ] },
  { name: 'Signs', icon: '✅', items: [
    E('✅', 'done yes ok hoyeche হয়েছে'), E('❌', 'no cross na না'), E('❗', 'important'), E('❓', 'question proshno প্রশ্ন'), E('💤', 'sleep ghum ঘুম'), E('💥', 'boom'), E('💦', 'water pani পানি'), E('🎵', 'music gaan গান'), E('📸', 'photo chobi ছবি'), E('📞', 'call phone ফোন'), E('💰', 'money taka টাকা'), E('⏰', 'alarm time shomoy সময়'), E('💋', 'kiss chumu চুমু'),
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
  { id: 'birthday', emoji: '🎈', title: 'Happy birthday · শুভ জন্মদিন', blurb: 'Balloons float up', effect: 'balloons', words: ['happy birthday', 'শুভ জন্মদিন'] },
  { id: 'eid', emoji: '🌙', title: 'Eid Mubarak · ঈদ মোবারক', blurb: 'Moon and lanterns', effect: 'eid', words: ['eid mubarak', 'ঈদ মোবারক'] },
  { id: 'congrats', emoji: '🎉', title: 'Congratulations · অভিনন্দন', blurb: 'Party poppers', effect: 'confetti', words: ['congratulations', 'অভিনন্দন'] },
  { id: 'boishakh', emoji: '🌸', title: 'Shubho Noboborsho · শুভ নববর্ষ', blurb: 'Petals and marigolds', effect: 'petals', words: ['shubho noboborsho', 'শুভ নববর্ষ'] },
  { id: 'love', emoji: '❤️', title: 'I love you · ভালোবাসি', blurb: 'Hearts float up', effect: 'hearts', words: ['i love you', 'ভালোবাসি'] },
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
  1, 21, 2, 26, 22, 25, 14, 5, 3, 11, 4, 23, // Default, Love, Night, Cat Love, Space, Biral, Jonaki, Sunset, Ocean, Shiuli, Mint, City Night
  6, 7, 9, 15, // Boishakh, Eid, Falgun, Bijoy
  8, 19, 13, 12, 10, 24, 20, // Shapla, Cha Bagan, Kash Phul, Krishnachura, Monsoon, Mountains, Chithi
  27, 28, // Pop, Neon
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
    3: ['Clear water and white sand at Cox’s Bazar.', 'beach'],
    4: ['Soft green sprigs, light and quiet.', 'mint'],
    5: ['A country boat going home on the Padma.', 'sunset'],
  };
  const all = [
    ...getThemePreviews().map((t): ThemeEntry => ({ ...t, group: t.id === 3 || t.id === 5 ? 'Nature' : 'Classic', description: info[t.id]?.[0] ?? '', wallpaper: info[t.id]?.[1] })),
    local(6, 'Festival', 'Boishakh', 'boishakh', '#FFF1DF', '#B3142D', 'Alpona, an owl mask and paper pennants.', { celebrate: 'confetti' }),
    local(7, 'Festival', 'Eid', 'eid', '#0F4A42', '#12805F', 'Golden lanterns over a quiet mosque.', { dark: true, celebrate: 'eid' }),
    local(9, 'Festival', 'Falgun', 'falgun', '#CDE3EA', '#B8330E', 'Palash in flower and a kokil singing.', { celebrate: 'petals' }),
    local(15, 'Festival', 'Bijoy', 'bijoy', '#0B6B47', '#C62839', 'The Martyrs’ Memorial and a red sun, still in the water.', { dark: true, celebrate: 'confetti' }),
    local(27, 'Classic', 'Pop', 'pop', '#FFEAF3', '#6B4EE6', 'Hearts, stars and candy colours on pink.', { celebrate: 'confetti' }),
    local(28, 'Classic', 'Neon', 'neon', '#140A26', '#7A3FF2', 'Violet light in the dark, for late talks.', { dark: true }),
    local(21, 'Classic', 'Love', 'hearts', '#FFDCE8', '#FF4E8C', 'Hearts for the one you love.', { celebrate: 'hearts' }),
    local(26, 'Classic', 'Cat Love', 'cuddle', '#FFE9DC', '#FF4E8C', 'Two cats close together under bagan bilash.', { celebrate: 'hearts' }),
    local(20, 'Bangla', 'Chithi', 'chithi', '#FBF3E4', '#8A4B2A', 'An old letter, its envelope and a fountain pen.'),
    local(8, 'Bangla', 'Shapla', 'shapla', '#CDE8DD', '#0F766E', 'Water lilies on a still beel in the morning.'),
    local(10, 'Nature', 'Monsoon', 'monsoon', '#40566B', '#1273A8', 'Kadam flowers and rain on the river.', { dark: true }),
    local(11, 'Nature', 'Shiuli', 'shiuli', '#FFE0E9', '#FF4E8C', 'Autumn shiuli scattered on pink.', { celebrate: 'petals' }),
    local(12, 'Bangla', 'Krishnachura', 'krishnachura', '#FFEBDD', '#C8321C', 'Flame-red blossoms of early summer.', { celebrate: 'petals' }),
    local(13, 'Bangla', 'Kash Phul', 'kash', '#BFE0F8', '#1D64A8', 'White kash by the river under an autumn sky.'),
    local(14, 'Nature', 'Jonaki', 'jonaki', '#12394B', '#1F7A5C', 'Fireflies over a sleeping village.', { dark: true }),
    local(19, 'Bangla', 'Cha Bagan', 'cha', '#EAF6E6', '#B4501A', 'Morning mist over the tea hills of Sylhet.'),
    local(24, 'Nature', 'Mountains', 'mountains', '#2F5771', '#B5503A', 'First light on the snow, mist in the pines.', { dark: true }),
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

/** `stickers` are the texts a message carries (see stickerWire). `on`: everyone has it unless they take it away. */
export type StickerPackInfo = { id: string; name: string; nameBn?: string; emoji: string; stickers: string[]; on: boolean };
export const packName = (p: StickerPackInfo, bn: boolean): string => (bn && p.nameBn) || p.name;

/** Server pack -> pack. The team decides in the admin panel: on for everyone, in the shop, or for stories only (dropped here). Pure. */
export function mapStickerPack(x: any): StickerPackInfo | null {
  if (!x || x.id == null || x.chat === 'OFF') return null;
  // Pictures only: a pack of words is for stories.
  const stickers = (Array.isArray(x.stickers) ? x.stickers : []).map((t: any) => pictureSticker(t?.url, t?.motion)).filter((t: string | null): t is string => !!t);
  if (!stickers.length) return null;
  return { id: String(x.id), name: String(x.name || x.nameBn || 'Stickers'), ...(x.nameBn ? { nameBn: String(x.nameBn) } : {}), emoji: stickers[0], stickers: [...new Set<string>(stickers)], on: x.chat === 'DEFAULT' };
}

const readList = <T,>(key: string): T[] => {
  try { const v = JSON.parse(store().getString(key) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};
const writeList = (key: string, v: unknown[]) => { try { store().set(key, JSON.stringify(v)); } catch { /* a nicety */ } };

let packCache: StickerPackInfo[] | null = null;
let fetchedAt = 0;
/** GET /api/v1/stickers (+ GET /api/v2/me/sticker-packs for the added ones). Resolves true when the server answered now or a moment ago. */
export async function refreshStickers(): Promise<boolean> {
  if (packCache && Date.now() - fetchedAt < 60_000) return true;
  const r = await v2Request('GET', '/api/v1/stickers');
  if (!r.ok) return false;
  const rows = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.packs) ? r.data.packs : [];
  packCache = rows.map(mapStickerPack).filter(Boolean) as StickerPackInfo[];
  fetchedAt = Date.now();
  writeList('library', packCache);
  const mine = await v2Request('GET', '/api/v2/me/sticker-packs');
  const ids = Array.isArray(mine.data) ? mine.data : Array.isArray(mine.data?.packIds) ? mine.data.packIds : null;
  if (mine.ok && ids) writeList('packs', ids.map(String));
  return true;
}

/** Inside the app, so there are always stickers: offline, on a new phone and until the team publishes its own. */
const STARTER_PACKS: StickerPackInfo[] = STARTER.map(p => {
  const stickers = p.stickers.map(starterWire);
  return { id: p.id, name: p.name, nameBn: p.nameBn, emoji: stickers[0], stickers, on: true };
});

/** The team's packs. Until one of them is on for everyone, the app's own five come first. */
export function getStickerPacks(): StickerPackInfo[] {
  const server = packCache ?? readList<StickerPackInfo>('library');
  return server.some(p => p.on) ? server : [...STARTER_PACKS, ...server];
}

// Kept on the device; added ones are mirrored to GET/PUT /api/v2/me/sticker-packs.
export function getInstalledPackIds(): string[] {
  const added = readList<string>('packs');
  const away = readList<string>('packsAway');
  return getStickerPacks().filter(p => (p.on ? !away.includes(p.id) : added.includes(p.id))).map(p => p.id);
}
export function setPackInstalled(id: string, on: boolean): string[] {
  const pack = getStickerPacks().find(p => p.id === id);
  if (pack?.on) {
    const away = readList<string>('packsAway').filter(x => x !== id);
    writeList('packsAway', on ? away : [...away, id]);
  } else {
    const cur = readList<string>('packs').filter(x => x !== id);
    const next = on ? [...cur, id] : cur;
    writeList('packs', next);
    if (packCache) void v2Request('PUT', '/api/v2/me/sticker-packs', { packIds: next });
  }
  return getInstalledPackIds();
}

export const getRecentStickers = (): string[] => readList<string>('stickerRecents');
export const addRecentSticker = (g: string): void => writeList('stickerRecents', pushRecent(getRecentStickers(), g, 12));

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
/** True once the server's GIF proxy answered, on this run or an earlier one. Without it there is no GIF tab. */
export const gifsAvailable = (): boolean => gifsLive || store().getString('gifsLive') === '1' || !!savedGifs('');

type GifPage = { items: GifInfo[]; next?: string };
const GIF_FRESH_MS = 10 * 60_000;
const GIF_KEEP_MS = 24 * 3600_000;
const gifPages = new Map<string, GifPage & { at: number }>();
const gifAsks = new Map<string, Promise<GifPage & { available: boolean }>>();

/** The first page from earlier, to show at once. The trending page is kept on the phone for a day. */
export function savedGifs(query: string): (GifPage & { at: number }) | null {
  const q = query.trim();
  let page = gifPages.get(q);
  if (!page && !q) {
    try { page = JSON.parse(store().getString('gifTrending') ?? 'null') ?? undefined; } catch { page = undefined; }
    if (page) gifPages.set('', page);
  }
  return page?.items?.length && Date.now() - page.at < GIF_KEEP_MS ? page : null;
}

/** First page: from a moment ago when there is one, else from the server. Two askers share one request. */
export function loadGifs(query: string): Promise<GifPage & { available: boolean }> {
  const q = query.trim();
  const saved = savedGifs(q);
  if (saved && Date.now() - saved.at < GIF_FRESH_MS) return Promise.resolve({ available: true, items: saved.items, next: saved.next });
  const asked = gifAsks.get(q);
  if (asked) return asked;
  const ask = fetchGifs(q).then(r => {
    if (r.available && r.items.length) {
      const page = { items: r.items, next: r.next, at: Date.now() };
      if (gifPages.size > 30) gifPages.clear();
      gifPages.set(q, page);
      if (!q) try { store().set('gifTrending', JSON.stringify(page)); store().set('gifsLive', '1'); } catch { /* a nicety */ }
    }
    return r;
  }).finally(() => gifAsks.delete(q));
  gifAsks.set(q, ask);
  return ask;
}

/** Has this person sent a GIF? Then GIFs are loaded early. */
export const gifsUsed = (): boolean => store().getString('gifsUsed') === '1';
export const markGifsUsed = (): void => { try { store().set('gifsUsed', '1'); } catch { /* a nicety */ } };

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


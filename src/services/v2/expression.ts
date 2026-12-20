import { createMMKV, type MMKV } from 'react-native-mmkv';
import { V2_MOCKS_ENABLED } from './mockFlag';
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

/** Applies a skin tone (0 = default) to a hand emoji. Emoji that cannot take a tone are returned unchanged. */
export function applySkinTone(e: string, tone: number): string {
  if (!tone || tone < 0 || tone >= TONES.length) return e;
  const base = e.replace(/️/g, '');
  return base + TONES[tone];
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

/**
 * True when the text is only one to three emoji (spaces allowed): shown big with no bubble.
 * Any failure (older engines without Unicode property escapes) falls back to false.
 */
export function bigEmojiCount(text: string | null | undefined): number {
  try {
    const t = (text ?? '').replace(/\s+/g, '');
    if (!t) return 0;
    const unit = '(?:\\p{Regional_Indicator}{2}|[#*0-9]\\uFE0F?\\u20E3|\\p{Extended_Pictographic}(?:\\uFE0F|\\p{Emoji_Modifier})?(?:\\u200D\\p{Extended_Pictographic}(?:\\uFE0F|\\p{Emoji_Modifier})?)*)';
    if (!new RegExp(`^(?:${unit})+$`, 'u').test(t)) return 0;
    const n = (t.match(new RegExp(unit, 'gu')) ?? []).length;
    return n >= 1 && n <= 3 ? n : 0;
  } catch {
    return 0;
  }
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

export type ThemeGroup = 'Local' | 'Animated' | 'Classic';
export type ThemeEntry = ThemePreview & { group: ThemeGroup; animated: boolean; description: string };

const entry = (t: ThemePreview, group: ThemeGroup, description: string, animated = false): ThemeEntry => ({ ...t, group, animated, description });

/**
 * Gallery list. Ids 1-5 are the presets the thread can already render.
 * MOCK(backend): GET /api/v1/chat-themes -> [{ id, name, bg, incoming, outgoing, wallpaperUrl?, animated, version }].
 * Ids 6+ are shown only with mocks on, until the thread and server know them (an old app falls back to flat colour).
 */
export function getThemeGallery(): ThemeEntry[] {
  const base = getThemePreviews();
  const desc: Record<number, [ThemeGroup, string, boolean?]> = {
    1: ['Classic', 'The HopeChat pink. Follows light and dark.'],
    2: ['Classic', 'True dark with a violet accent.'],
    3: ['Classic', 'Cool and calm.'],
    4: ['Classic', 'Light and quiet.'],
    5: ['Classic', 'Warm peach to rose.'],
  };
  const list = base.map(t => entry(t, desc[t.id]?.[0] ?? 'Classic', desc[t.id]?.[1] ?? '', !!desc[t.id]?.[2]));
  if (!V2_MOCKS_ENABLED) return list;
  const extra: ThemeEntry[] = [
    entry({ id: 6, name: 'Boishakh', bg: ['#FFF0DC'], incoming: '#FFFFFF', outgoing: '#B3142D', outgoingText: '#FFFFFF', incomingText: '#2A1B1B' }, 'Local', 'Red and white, like a Pohela Boishakh panjabi.'),
    entry({ id: 7, name: 'Eid', bg: ['#0B3B35'], incoming: '#1E5A51', outgoing: '#E3BC5E', outgoingText: '#1F1700', incomingText: '#F7F3E6' }, 'Local', 'Deep green night with gold bubbles.'),
    entry({ id: 8, name: 'Shapla', bg: ['#DDEFE8'], incoming: '#FFFFFF', outgoing: '#0F766E', outgoingText: '#FFFFFF', incomingText: '#143028' }, 'Local', 'Water-lily white over pond green.'),
    entry({ id: 9, name: 'Falgun', bg: ['#FFE08A'], incoming: '#FFFFFF', outgoing: '#92400E', outgoingText: '#FFFFFF', incomingText: '#3B2A00' }, 'Local', 'Marigold yellow for spring.'),
    entry({ id: 10, name: 'Monsoon', bg: ['#34475A'], incoming: '#4A6075', outgoing: '#1B5D79', outgoingText: '#FFFFFF', incomingText: '#FFFFFF' }, 'Animated', 'Soft rain on a grey-blue sky.', true),
    entry({ id: 11, name: 'Shiuli', bg: ['#FFE7ED'], incoming: '#FFFFFF', outgoing: '#A8124F', outgoingText: '#FFFFFF', incomingText: '#33202A' }, 'Animated', 'Autumn flowers drift down slowly.', true),
  ];
  return [...extra.filter(t => t.group === 'Local'), ...list, ...extra.filter(t => t.group === 'Animated')];
}

export const THEME_FILTERS: Array<'All' | ThemeGroup> = ['All', 'Local', 'Animated', 'Classic'];
export function filterThemes(list: ThemeEntry[], group: 'All' | ThemeGroup): ThemeEntry[] {
  return group === 'All' ? list : list.filter(t => t.group === group);
}

/* ───────── Wallpaper settings (local) ───────── */

export type WallpaperSettings = { color: string | null; blur: number; dim: number; darkDim: number };
export const DEFAULT_WALLPAPER: WallpaperSettings = { color: null, blur: 0, dim: 10, darkDim: 30 };
export const WALLPAPER_COLORS = ['#FFE3C8', '#C9E6E1', '#D9F0FF', '#FFD6E4', '#E6DDFB', '#12121A', '#0B3B35', '#FFF3B0'];

// MOCK(backend): wallpaper is local only (backend guide section 14). The thread must read these to apply colour, blur and dim.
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
    .filter((g: unknown): g is string => typeof g === 'string' && g.length > 0);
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

export function getStickerPacks(): StickerPackInfo[] {
  if (packCache) return packCache;
  if (!V2_MOCKS_ENABLED) return [];
  return [
    { id: 'eid', name: 'Eid Mubarak', emoji: '🌙', stickers: ['🌙', '🕌', '🍬', '🐐', '🎆', '🤲', '🌟', '💚'], sizeMb: 1.8, animated: true, category: 'Festive' },
    { id: 'cha', name: 'Cha-er Adda', emoji: '☕', stickers: ['☕', '🍵', '🥟', '🛺', '☔', '📚', '😋', '🥱'], sizeMb: 1.2, animated: true, category: 'Bangla' },
    { id: 'rain', name: 'Brishti', emoji: '☔', stickers: ['☔', '🌧️', '🌈', '🪷', '🐸', '🚤', '🌾', '🧥'], sizeMb: 2.1, animated: true, category: 'Bangla' },
    { id: 'ilish', name: 'Ilish Mach', emoji: '🐟', stickers: ['🐟', '🍛', '🌶️', '🍚', '😋', '🔥', '🍋', '🥄'], sizeMb: 0.9, animated: false, category: 'Featured' },
  ];
}

// Installed pack ids: kept on the device and mirrored to GET/PUT /api/v2/me/sticker-packs.
export function getInstalledPackIds(): string[] {
  try {
    const raw = store().getString('packs');
    if (raw) return JSON.parse(raw) as string[];
  } catch { /* fall through */ }
  return V2_MOCKS_ENABLED && !packCache ? ['eid'] : [];
}
export function setPackInstalled(id: string, on: boolean): string[] {
  const cur = getInstalledPackIds().filter(x => x !== id);
  const next = on ? [...cur, id] : cur;
  try { store().set('packs', JSON.stringify(next)); } catch { /* ignore */ }
  if (packCache) void v2Request('PUT', '/api/v2/me/sticker-packs', { packIds: next });
  return next;
}

export type GifInfo = { id: string; title: string; keywords: string; color: string; emoji: string; url?: string };

const GIF_COLORS = ['#FFD6A5', '#BDE3D6', '#FFC8DD', '#CDB4FF', '#FFAFCC', '#A2D2FF'];
/** Server GIF row -> tile. Rows without an image url are dropped. Pure. */
export function mapGif(x: any, i = 0): GifInfo | null {
  const url = x?.previewUrl ?? x?.preview ?? x?.url;
  if (!x || x.id == null || typeof url !== 'string' || !url) return null;
  return { id: String(x.id), title: String(x.title ?? 'GIF'), keywords: '', color: GIF_COLORS[i % GIF_COLORS.length], emoji: '🎞️', url };
}

let gifsLive = false;
/** True once the server's GIF proxy answered, or sample data is on. */
export const gifsAvailable = (): boolean => gifsLive || V2_MOCKS_ENABLED;

/**
 * GET /api/v2/gifs/search?q= (or /trending when the query is empty). The server proxies the provider and never
 * receives the chat or user. Falls back to the sample list only when mocks are on and the endpoint is missing.
 */
export async function fetchGifs(query: string): Promise<{ available: boolean; items: GifInfo[] }> {
  const q = query.trim();
  const r = await v2Request('GET', q ? `/api/v2/gifs/search?q=${encodeURIComponent(q)}` : '/api/v2/gifs/trending');
  if (r.ok) {
    gifsLive = true;
    const rows = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.items) ? r.data.items : Array.isArray(r.data?.results) ? r.data.results : [];
    return { available: true, items: rows.map((g: any, i: number) => mapGif(g, i)).filter(Boolean) as GifInfo[] };
  }
  if (r.unavailable) {
    if (V2_MOCKS_ENABLED) return { available: true, items: searchGifs(q) };
  }
  return { available: false, items: [] };
}

// Sample GIF tiles (dev builds only). The real list comes from fetchGifs.
export function searchGifs(query: string): GifInfo[] {
  if (!V2_MOCKS_ENABLED) return [];
  const all: GifInfo[] = [
    { id: 'g1', title: 'Haha', keywords: 'haha laugh হাসি hashi funny', color: '#FFD6A5', emoji: '😂' },
    { id: 'g2', title: 'Eid Mubarak', keywords: 'eid ঈদ mubarak moon', color: '#BDE3D6', emoji: '🌙' },
    { id: 'g3', title: 'Thank you', keywords: 'thanks ধন্যবাদ dhonnobad', color: '#FFC8DD', emoji: '🙏' },
    { id: 'g4', title: 'Party', keywords: 'party celebrate উৎসব', color: '#CDB4FF', emoji: '🥳' },
    { id: 'g5', title: 'Love', keywords: 'love ভালোবাসা bhalobasa heart', color: '#FFAFCC', emoji: '🥰' },
    { id: 'g6', title: 'Rain', keywords: 'rain brishti বৃষ্টি', color: '#A2D2FF', emoji: '☔' },
  ];
  const words = norm(query).split(/\s+/).filter(Boolean);
  return words.length ? all.filter(g => words.every(w => norm(`${g.title} ${g.keywords}`).includes(w))) : all;
}

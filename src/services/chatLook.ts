import { emojiOnlyCount } from '../utils/emoji';
import { getConvAppearance, getEffectiveQuickReaction, getEffectiveReactionPalette, setConvAppearance } from './chatPrefs';
import { fetchChatTheme, saveChatTheme } from './userSettingsService';
import { DEFAULT_WALLPAPER, getWallpaperSettings, setWallpaperSettings, type WallpaperSettings } from './v2/expression';
import { builtInUri, forgetPhoto } from './v2/wallpapers';

/**
 * How a chat looks for everyone in it: the theme plus HopeChat's own wallpaper or a colour.
 *
 * It travels in the server's per-chat `theme` text. A theme alone is just its number ("3"), which every
 * app version reads. With a wallpaper it is "3|w=hoppi|c=|b=0|d=0|n=70"; older apps skip that and keep
 * the theme they had. A person's own photo or link is never shared.
 *
 * In a one-to-one chat the quick reactions travel along as a last part, "3|q=👍 ❤️ 😂 …": the one-tap emoji, then the
 * row. Without a shared theme the number is 0, which apps from before this skip altogether.
 */
export type ChatLook = { themeId: number; wallpaperUri: string | null; settings: WallpaperSettings };

const BUILT_IN = 'hcwall:';
export const isPrivateWallpaper = (uri: string | null | undefined): boolean => !!uri && !uri.startsWith(BUILT_IN);

export function encodeLook(l: ChatLook): string {
  const w = l.wallpaperUri?.startsWith(BUILT_IN) ? l.wallpaperUri.slice(BUILT_IN.length) : '';
  const c = isPrivateWallpaper(l.wallpaperUri) ? '' : l.settings.color ?? '';
  if (!w && !c) return String(l.themeId);
  return `${l.themeId}|w=${w}|c=${c}|b=${l.settings.blur}|d=${l.settings.dim}|n=${l.settings.darkDim}`;
}

const QUICK = 'q=';
const parts = (raw: string | null | undefined) => String(raw ?? '').split('|');
/** The value without the quick reactions, and the quick reactions by themselves. */
const lookPart = (raw: string | null | undefined): string => parts(raw).filter(p => !p.startsWith(QUICK)).join('|');
const quickPart = (raw: string | null | undefined): string => parts(raw).find(p => p.startsWith(QUICK))?.slice(QUICK.length) ?? '';

export type QuickReactions = { quick: string; palette: string[] };
export const encodeQuick = (r: QuickReactions): string => [r.quick, ...r.palette.slice(0, 6)].join(' ').replace(/\|/g, '');
export function decodeQuick(value: string): QuickReactions | null {
  const list = value.split(' ').filter(Boolean);
  // Only emoji: whatever else someone sends must never end up as a button.
  if (list.length < 2 || list.length > 7 || !list.every(e => emojiOnlyCount(e) === 1)) return null;
  return { quick: list[0]!, palette: list.slice(1) };
}
/** What goes to the server for this chat: its look with its quick reactions, so saving one never drops the other. */
export function sharedValue(chatId: string, look: string | undefined): string {
  const quick = getConvAppearance(chatId).sharedQuick;
  return `${look ?? '0'}${quick ? `|${QUICK}${quick}` : ''}`;
}

/** Null when the value is empty or not a look. */
export function decodeLook(raw: string | null | undefined): ChatLook | null {
  const [id, ...rest] = String(raw ?? '').split('|');
  const themeId = Number(id);
  if (!id || !Number.isInteger(themeId) || themeId <= 0) return null;
  const f = Object.fromEntries(rest.map(p => [p.slice(0, 1), p.slice(2)]));
  const w = /^[a-z0-9-]+$/.test(f.w ?? '') ? f.w : null;
  const color = /^#[0-9a-f]{6}$/i.test(f.c ?? '') ? f.c : null;
  if (!w && !color) return { themeId, wallpaperUri: null, settings: { ...DEFAULT_WALLPAPER } };
  const num = (v: string | undefined, max: number) => Math.max(0, Math.min(max, Math.round(Number(v)) || 0));
  return { themeId, wallpaperUri: w ? builtInUri(w) : null, settings: { color, blur: num(f.b, 20), dim: num(f.d, 60), darkDim: num(f.n, 80) } };
}

/**
 * Take over the look the server has. Nothing happens when it is the one already taken over, so opening a
 * chat never removes a photo set on this phone; a newer change by someone else does replace it.
 */
export function applyRemoteLook(chatId: string, remote: string | null | undefined): boolean {
  const quick = applyRemoteQuick(chatId, quickPart(remote));
  return applyLook(chatId, lookPart(remote)) || quick;
}

function applyRemoteQuick(chatId: string, value: string): boolean {
  const r = value && getConvAppearance(chatId).sharedQuick !== value ? decodeQuick(value) : null;
  if (r) setConvAppearance(chatId, { quickReaction: r.quick, reactionEmojiPalette: r.palette, sharedQuick: value });
  return !!r;
}

function applyLook(chatId: string, raw: string): boolean {
  const look = decodeLook(raw);
  if (!look) return false;
  const conv = getConvAppearance(chatId);
  if (conv.sharedLook === raw) return false;
  // First sync since the update and the server only knows a theme: keep this phone's wallpaper.
  if (conv.sharedLook === undefined && !look.wallpaperUri && !look.settings.color) {
    setConvAppearance(chatId, { themePresetId: look.themeId, sharedLook: String(raw) });
    return true;
  }
  void forgetPhoto(conv.wallpaperUri);
  setWallpaperSettings(chatId, look.settings);
  setConvAppearance(chatId, { themePresetId: look.themeId, wallpaperUri: look.wallpaperUri, sharedLook: String(raw) });
  return true;
}

/** Everything this phone holds about a chat's look, so a change can be taken back exactly. */
export type LookSnapshot = ChatLook & { shared: string | undefined };

export function readLook(chatId: string, themeId: number): LookSnapshot {
  const conv = getConvAppearance(chatId);
  return { themeId, wallpaperUri: conv.wallpaperUri ?? null, settings: getWallpaperSettings(chatId), shared: conv.sharedLook };
}

export function writeLook(chatId: string, l: LookSnapshot): void {
  setWallpaperSettings(chatId, l.settings);
  setConvAppearance(chatId, { themePresetId: l.themeId, wallpaperUri: l.wallpaperUri, sharedLook: l.shared });
}

/**
 * Set a one-to-one chat's quick reactions for both people. Shown here at once; put back when it could not be saved.
 */
export async function shareQuickReactions(
  chatId: string, next: Partial<QuickReactions>, token: string | null | undefined, v2: boolean,
): Promise<boolean> {
  const before = getConvAppearance(chatId);
  const r = { quick: next.quick ?? getEffectiveQuickReaction(chatId), palette: next.palette ?? getEffectiveReactionPalette(chatId) };
  const value = encodeQuick(r);
  if (value === before.sharedQuick) return true;
  setConvAppearance(chatId, { quickReaction: r.quick, reactionEmojiPalette: r.palette, sharedQuick: value });
  // The theme on the server may be newer than what this phone took over.
  const look = lookPart(token ? await fetchChatTheme(chatId, token, v2) : null) || before.sharedLook;
  if (token && (await saveChatTheme(chatId, sharedValue(chatId, look), token, v2)) === 'ok') return true;
  if (getConvAppearance(chatId).sharedQuick === value) {
    setConvAppearance(chatId, { quickReaction: before.quickReaction, reactionEmojiPalette: before.reactionEmojiPalette, sharedQuick: before.sharedQuick });
  }
  return false;
}

import RNFS from 'react-native-fs';
import { getChatAppearance, getConvAppearance, type ChatAppearance, type ConvAppearance } from '../chatPrefs';
import { skinFor, type ChatSkin } from './chatSkin';
import { getThemeGallery, getWallpaperSettings, type ThemeEntry, type WallpaperSettings } from './expression';

/**
 * HopeChat's own wallpapers (drawn by scripts/wallpapers/generate.js) and the one place that decides
 * what is behind a chat. A saved wallpaper is a string: `hcwall:<id>` (built in), `hcfile:<name>`
 * (a photo copied into the app's documents), or a plain link.
 */
export type WallpaperGroup = 'Popular' | 'HopeChat' | 'Bangla' | 'Nature';
export type Wallpaper = { id: string; name: string; group: WallpaperGroup; dark: boolean; night?: string; source: number; thumb: number };

export const WALLPAPERS: Wallpaper[] = [
  { id: 'classic', name: 'Classic', group: 'Popular', dark: false, night: 'classic-dark', source: require('../../assets/wallpapers/classic.jpg'), thumb: require('../../assets/wallpapers/thumbs/classic.jpg') },
  { id: 'classic-dark', name: 'Classic Dark', group: 'Popular', dark: true, source: require('../../assets/wallpapers/classic-dark.jpg'), thumb: require('../../assets/wallpapers/thumbs/classic-dark.jpg') },
  { id: 'pop', name: 'Pop', group: 'Popular', dark: false, source: require('../../assets/wallpapers/pop.jpg'), thumb: require('../../assets/wallpapers/thumbs/pop.jpg') },
  { id: 'neon', name: 'Neon', group: 'Popular', dark: true, source: require('../../assets/wallpapers/neon.jpg'), thumb: require('../../assets/wallpapers/thumbs/neon.jpg') },
  { id: 'moon-cat', name: 'Moon Cat', group: 'Popular', dark: true, source: require('../../assets/wallpapers/moon-cat.jpg'), thumb: require('../../assets/wallpapers/thumbs/moon-cat.jpg') },
  { id: 'cuddle', name: 'Cat Love', group: 'Popular', dark: false, source: require('../../assets/wallpapers/cuddle.jpg'), thumb: require('../../assets/wallpapers/thumbs/cuddle.jpg') },
  { id: 'star-cats', name: 'Star Cats', group: 'Popular', dark: true, source: require('../../assets/wallpapers/star-cats.jpg'), thumb: require('../../assets/wallpapers/thumbs/star-cats.jpg') },
  { id: 'biral', name: 'Biral', group: 'Popular', dark: false, source: require('../../assets/wallpapers/biral.jpg'), thumb: require('../../assets/wallpapers/thumbs/biral.jpg') },
  { id: 'meadow', name: 'Meadow', group: 'Popular', dark: false, source: require('../../assets/wallpapers/meadow.jpg'), thumb: require('../../assets/wallpapers/thumbs/meadow.jpg') },
  { id: 'sky', name: 'Sky', group: 'Popular', dark: false, source: require('../../assets/wallpapers/sky.jpg'), thumb: require('../../assets/wallpapers/thumbs/sky.jpg') },
  { id: 'hearts', name: 'Hearts', group: 'Popular', dark: false, source: require('../../assets/wallpapers/hearts.jpg'), thumb: require('../../assets/wallpapers/thumbs/hearts.jpg') },
  { id: 'coral', name: 'Coral', group: 'Popular', dark: false, source: require('../../assets/wallpapers/coral.jpg'), thumb: require('../../assets/wallpapers/thumbs/coral.jpg') },
  { id: 'violet', name: 'Violet', group: 'Popular', dark: true, source: require('../../assets/wallpapers/violet.jpg'), thumb: require('../../assets/wallpapers/thumbs/violet.jpg') },
  { id: 'ocean', name: 'Ocean', group: 'Popular', dark: true, source: require('../../assets/wallpapers/ocean.jpg'), thumb: require('../../assets/wallpapers/thumbs/ocean.jpg') },
  { id: 'mountains', name: 'Mountains', group: 'Popular', dark: true, source: require('../../assets/wallpapers/mountains.jpg'), thumb: require('../../assets/wallpapers/thumbs/mountains.jpg') },
  { id: 'city', name: 'City Night', group: 'Popular', dark: true, source: require('../../assets/wallpapers/city.jpg'), thumb: require('../../assets/wallpapers/thumbs/city.jpg') },
  { id: 'space', name: 'Space', group: 'Popular', dark: true, source: require('../../assets/wallpapers/space.jpg'), thumb: require('../../assets/wallpapers/thumbs/space.jpg') },
  { id: 'beach', name: 'Beach', group: 'Popular', dark: false, source: require('../../assets/wallpapers/beach.jpg'), thumb: require('../../assets/wallpapers/thumbs/beach.jpg') },
  { id: 'geo', name: 'Geometric', group: 'Popular', dark: false, source: require('../../assets/wallpapers/geo.jpg'), thumb: require('../../assets/wallpapers/thumbs/geo.jpg') },
  { id: 'graphite', name: 'Graphite', group: 'Popular', dark: true, source: require('../../assets/wallpapers/graphite.jpg'), thumb: require('../../assets/wallpapers/thumbs/graphite.jpg') },
  { id: 'black', name: 'Pure Black', group: 'Popular', dark: true, source: require('../../assets/wallpapers/black.jpg'), thumb: require('../../assets/wallpapers/thumbs/black.jpg') },
  { id: 'hoppi', name: 'Hoppi', group: 'HopeChat', dark: false, night: 'hoppi-night', source: require('../../assets/wallpapers/hoppi.jpg'), thumb: require('../../assets/wallpapers/thumbs/hoppi.jpg') },
  { id: 'hoppi-night', name: 'Hoppi Night', group: 'HopeChat', dark: true, source: require('../../assets/wallpapers/hoppi-night.jpg'), thumb: require('../../assets/wallpapers/thumbs/hoppi-night.jpg') },
  { id: 'chithi', name: 'Chithi', group: 'HopeChat', dark: false, source: require('../../assets/wallpapers/chithi.jpg'), thumb: require('../../assets/wallpapers/thumbs/chithi.jpg') },
  { id: 'aurora', name: 'Aurora', group: 'HopeChat', dark: false, night: 'aurora-night', source: require('../../assets/wallpapers/aurora.jpg'), thumb: require('../../assets/wallpapers/thumbs/aurora.jpg') },
  { id: 'aurora-night', name: 'Aurora Night', group: 'HopeChat', dark: true, source: require('../../assets/wallpapers/aurora-night.jpg'), thumb: require('../../assets/wallpapers/thumbs/aurora-night.jpg') },
  { id: 'mint', name: 'Mint', group: 'HopeChat', dark: false, source: require('../../assets/wallpapers/mint.jpg'), thumb: require('../../assets/wallpapers/thumbs/mint.jpg') },
  { id: 'boishakh', name: 'Boishakh', group: 'Bangla', dark: false, source: require('../../assets/wallpapers/boishakh.jpg'), thumb: require('../../assets/wallpapers/thumbs/boishakh.jpg') },
  { id: 'alpona', name: 'Alpona', group: 'Bangla', dark: false, source: require('../../assets/wallpapers/alpona.jpg'), thumb: require('../../assets/wallpapers/thumbs/alpona.jpg') },
  { id: 'eid', name: 'Eid Night', group: 'Bangla', dark: true, source: require('../../assets/wallpapers/eid.jpg'), thumb: require('../../assets/wallpapers/thumbs/eid.jpg') },
  { id: 'falgun', name: 'Falgun', group: 'Bangla', dark: false, source: require('../../assets/wallpapers/falgun.jpg'), thumb: require('../../assets/wallpapers/thumbs/falgun.jpg') },
  { id: 'bijoy', name: 'Bijoy', group: 'Bangla', dark: true, source: require('../../assets/wallpapers/bijoy.jpg'), thumb: require('../../assets/wallpapers/thumbs/bijoy.jpg') },
  { id: 'padma', name: 'Padma', group: 'Nature', dark: false, source: require('../../assets/wallpapers/padma.jpg'), thumb: require('../../assets/wallpapers/thumbs/padma.jpg') },
  { id: 'shapla', name: 'Shapla', group: 'Nature', dark: false, source: require('../../assets/wallpapers/shapla.jpg'), thumb: require('../../assets/wallpapers/thumbs/shapla.jpg') },
  { id: 'shiuli', name: 'Shiuli', group: 'Nature', dark: false, source: require('../../assets/wallpapers/shiuli.jpg'), thumb: require('../../assets/wallpapers/thumbs/shiuli.jpg') },
  { id: 'krishnachura', name: 'Krishnachura', group: 'Nature', dark: false, source: require('../../assets/wallpapers/krishnachura.jpg'), thumb: require('../../assets/wallpapers/thumbs/krishnachura.jpg') },
  { id: 'kash', name: 'Kash Phul', group: 'Nature', dark: false, source: require('../../assets/wallpapers/kash.jpg'), thumb: require('../../assets/wallpapers/thumbs/kash.jpg') },
  { id: 'jonaki', name: 'Jonaki', group: 'Nature', dark: true, source: require('../../assets/wallpapers/jonaki.jpg'), thumb: require('../../assets/wallpapers/thumbs/jonaki.jpg') },
  { id: 'cha', name: 'Cha Bagan', group: 'Nature', dark: false, source: require('../../assets/wallpapers/cha.jpg'), thumb: require('../../assets/wallpapers/thumbs/cha.jpg') },
  { id: 'monsoon', name: 'Monsoon', group: 'Nature', dark: true, source: require('../../assets/wallpapers/monsoon.jpg'), thumb: require('../../assets/wallpapers/thumbs/monsoon.jpg') },
  { id: 'sunset', name: 'Sunset', group: 'Nature', dark: true, source: require('../../assets/wallpapers/sunset.jpg'), thumb: require('../../assets/wallpapers/thumbs/sunset.jpg') },
];
export const WALLPAPER_GROUPS: WallpaperGroup[] = ['Popular', 'HopeChat', 'Bangla', 'Nature'];

const BUILT_IN = 'hcwall:';
const FILE = 'hcfile:';
const PHOTO_DIR = `${RNFS.DocumentDirectoryPath}/wallpapers`;
/** How much a light wallpaper is dimmed in dark mode, so pale art does not glare at night. */
export const NIGHT_DIM = 70;

export const wallpaperById = (id: string | null | undefined): Wallpaper | null => WALLPAPERS.find(w => w.id === id) ?? null;
export const builtInUri = (id: string): string => BUILT_IN + id;
/** The plain white (dark at night) chat, chosen on purpose: it also hides a theme's picture. */
export const PLAIN_URI = `${BUILT_IN}plain`;
export const builtInOf = (uri: string | null | undefined): Wallpaper | null =>
  uri?.startsWith(BUILT_IN) ? wallpaperById(uri.slice(BUILT_IN.length)) : null;

type Source = number | { uri: string };
/** What to hand to <Image>, or null when the wallpaper is unknown (a newer app saved it). */
export function wallpaperSource(uri: string | null | undefined): Source | null {
  if (!uri) return null;
  if (uri.startsWith(BUILT_IN)) return builtInOf(uri)?.source ?? null;
  if (uri.startsWith(FILE)) return { uri: `file://${PHOTO_DIR}/${uri.slice(FILE.length)}` };
  return { uri };
}

/**
 * The picker hands out a temporary file that the phone may delete, so keep our own copy. Only the
 * file name is saved: the documents folder moves when iOS updates the app.
 */
export async function keepPhoto(uri: string): Promise<string> {
  if (!/^(file|content):/.test(uri)) return uri;
  await RNFS.mkdir(PHOTO_DIR);
  const name = `wp_${Date.now()}.jpg`;
  await RNFS.copyFile(uri, `${PHOTO_DIR}/${name}`);
  return FILE + name;
}
export async function forgetPhoto(uri: string | null | undefined): Promise<void> {
  if (uri?.startsWith(FILE)) await RNFS.unlink(`${PHOTO_DIR}/${uri.slice(FILE.length)}`).catch(() => undefined);
}

const isDarkHex = (hex: string): boolean => {
  const n = parseInt(hex.slice(1, 7), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 128;
};

export type ChatBackdrop = {
  source: Source | null;
  color: string | null;
  blur: number;
  /** 0-90, the black laid over the picture. */
  dim: number;
  /** Text and bubbles on it need the dark palette. */
  dark: boolean;
  /** Colour of your own bubbles when the chat has a theme, else null. */
  bubbleOut: string | null;
  /** Header and footer colours of the chat's theme, else null. */
  skin: ChatSkin | null;
};

type Input = {
  isDark: boolean;
  conv: ConvAppearance;
  convWp: WallpaperSettings;
  global: Pick<ChatAppearance, 'themePresetId' | 'wallpaperUri'>;
  globalWp: WallpaperSettings;
  remoteUrl?: string | null;
  remotePreset?: number | null;
  themes: ThemeEntry[];
};

/**
 * Order: this chat's wallpaper or colour, this chat's theme, what the server says, then the choice
 * made for all chats. Theme 1 ("Default") means a plain background. Pure.
 */
export function resolveBackdrop(i: Input): ChatBackdrop | null {
  const pct = (v: number) => Math.max(0, Math.min(90, v));
  const presetId = i.conv.themePresetId ?? (i.remotePreset || undefined) ?? i.global.themePresetId;
  const theme = i.themes.find(t => t.id === presetId && t.id !== 1) ?? null;
  const bubbleOut = theme?.outgoing ?? null;
  const skin = (dark: boolean) => (theme ? skinFor(theme.id, theme.outgoing, dark) : null);
  const picture = (uri: string | null | undefined, wp: WallpaperSettings): ChatBackdrop | null => {
    const source = wallpaperSource(uri);
    if (source == null) return null;
    const own = builtInOf(uri);
    const dark = own?.dark ?? false;
    if (own?.night && i.isDark) return { source: wallpaperById(own.night)!.source, color: null, blur: wp.blur, dim: pct(wp.dim), dark: true, bubbleOut, skin: skin(true) };
    return { source, color: null, blur: wp.blur, dim: pct(wp.dim + (i.isDark && !dark ? wp.darkDim : 0)), dark: dark || i.isDark, bubbleOut, skin: skin(dark || i.isDark) };
  };
  const colour = (wp: WallpaperSettings): ChatBackdrop | null => {
    if (!wp.color) return null;
    const dark = isDarkHex(wp.color);
    return { source: null, color: wp.color, blur: 0, dim: pct(wp.dim + (i.isDark && !dark ? wp.darkDim : 0)), dark: dark || i.isDark, bubbleOut, skin: skin(dark || i.isDark) };
  };
  const themed = (): ChatBackdrop | null =>
    theme?.wallpaper ? picture(builtInUri(theme.wallpaper), { color: null, blur: 0, dim: 0, darkDim: NIGHT_DIM }) : null;

  if (i.conv.wallpaperUri === PLAIN_URI) return null;
  return (
    picture(i.conv.wallpaperUri, i.convWp) ??
    colour(i.convWp) ??
    (i.conv.themePresetId != null
      ? themed()
      : picture(i.remoteUrl, i.convWp) ??
        (i.remotePreset ? themed() : picture(i.global.wallpaperUri, i.globalWp) ?? colour(i.globalWp) ?? themed()))
  );
}

export function getChatBackdrop(chatId: string, isDark: boolean, remoteUrl?: string | null, remotePreset?: number | null): ChatBackdrop | null {
  return resolveBackdrop({
    isDark,
    conv: getConvAppearance(chatId),
    convWp: getWallpaperSettings(chatId),
    global: getChatAppearance(),
    globalWp: getWallpaperSettings(undefined),
    remoteUrl,
    remotePreset,
    themes: getThemeGallery(),
  });
}

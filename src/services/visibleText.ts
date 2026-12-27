import { locationLabel } from './location/geo';
import { parseGifText } from './v2/gifWire';
import { isPictureSticker } from './v2/stickerWire';

/** One line for a message whose text is a wire format, never words someone typed. Null: ordinary text. */
export const wireLabel = (text: unknown): string | null => locationLabel(text) ?? (parseGifText(text) ? 'GIF' : isPictureSticker(text) ? 'Sticker' : null);

/** The wire's own pin, for older apps. This app draws its own icon instead (components/location/PlaceText). */
const PLACE_EMOJI = /^\u{1F4CD} (?=\S)/u;

/** What lists, quotes, pins and search may show: never coordinates or a link standing in for a picture. */
export const visibleText = (text: string): string => (wireLabel(text) ?? text).replace(PLACE_EMOJI, '');

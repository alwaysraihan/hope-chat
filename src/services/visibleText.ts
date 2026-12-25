import { locationLabel } from './location/geo';
import { parseGifText } from './v2/gifWire';

/** One line for a message whose text is a wire format, never words someone typed. Null: ordinary text. */
export const wireLabel = (text: unknown): string | null => locationLabel(text) ?? (parseGifText(text) ? 'GIF' : null);

/** What lists, quotes, pins and search may show: never coordinates or a link standing in for a picture. */
export const visibleText = (text: string): string => wireLabel(text) ?? text;

import { parseLocationText } from '../services/location/geo';
import { parseDocumentWire } from '../services/v2/documentWire';

/** Kinds whose text is a fallback or a wire format, never words someone typed. */
const NON_TEXT_KINDS = new Set(['file', 'location', 'location_live', 'contact', 'sticker', 'gif']);

/**
 * The text the message menu's Copy puts on the clipboard, or null when there is
 * nothing a person typed: photos, videos, voice notes, documents and locations.
 */
export function copyableText(msg: {
  text?: string | null;
  media?: unknown;
  kind?: string | null;
}): string | null {
  const text = (msg.text ?? '').trim();
  if (!text || msg.media) return null;
  if (msg.kind && NON_TEXT_KINDS.has(msg.kind)) return null;
  if (parseLocationText(text) || parseDocumentWire(text)) return null;
  return msg.text ?? null;
}

/**
 * A GIF travels as its picture address, so older apps show it as a photo. Only the provider's own media hosts count,
 * and the tracking part of the address is dropped.
 */
export type GifWire = { url: string; width?: number; height?: number };

const GIF_RE = /^https:\/\/(?:media\d*|i)\.giphy\.com\/[^\s?#]+\.gif(?:\?w=(\d{1,4})&h=(\d{1,4}))?$/i;

export function buildGifText(url: string, width?: number, height?: number): string | null {
  const bare = url.split(/[?#]/)[0]!;
  const text = width && height ? `${bare}?w=${Math.round(width)}&h=${Math.round(height)}` : bare;
  return parseGifText(text) ? text : null;
}

export function parseGifText(text: unknown): GifWire | null {
  const m = typeof text === 'string' ? GIF_RE.exec(text.trim()) : null;
  if (!m) return null;
  const width = Number(m[1]);
  const height = Number(m[2]);
  return { url: m[0].split('?')[0]!, ...(width > 0 && height > 0 ? { width, height } : {}) };
}

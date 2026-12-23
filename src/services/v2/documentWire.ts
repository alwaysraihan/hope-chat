/**
 * Chat documents: the rules and the wire format. No native imports, so it is unit-testable.
 *
 * A document travels like a photo: the file is uploaded, and its URL goes in the
 * (end-to-end encrypted) message content. The name and size ride in the URL
 * fragment, which is never sent to any server. Older apps show a plain link.
 *
 *   https://cdn/x.pdf#hcfile=1&n=Report.pdf&s=48213
 */
import { buildEncryptedMedia, parseEncryptedMedia } from '../e2ee/mediaLink';

const OOXML = 'application/vnd.openxmlformats-officedocument';

/** Keep in step with the backend's chatDocuments.ts allow-list. */
export const DOCUMENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: `${OOXML}.wordprocessingml.document`,
  xlsx: `${OOXML}.spreadsheetml.sheet`,
  pptx: `${OOXML}.presentationml.presentation`,
  txt: 'text/plain',
  csv: 'text/csv',
};

export const MAX_DOCUMENT_BYTES = 100 * 1024 * 1024;

export function extensionOfName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

/** The name comes from another person: no paths, no control or direction-override characters, bounded length. */
export function safeFileName(name: string): string {
  const base = (name.split(/[/\\]/).pop() ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069<>:"|?*#%]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  if (!base) return 'file';
  if (base.length <= 80) return base;
  const ext = extensionOfName(base).slice(0, 10);
  return ext ? `${base.slice(0, 79 - ext.length)}.${ext}` : base.slice(0, 80);
}

export type DocumentProblem = 'type' | 'size' | 'empty';

export function validateDocument(name: string, size: number | null | undefined): DocumentProblem | null {
  if (!DOCUMENT_TYPES[extensionOfName(name)]) return 'type';
  if (typeof size === 'number' && size > MAX_DOCUMENT_BYTES) return 'size';
  if (size === 0) return 'empty';
  return null;
}

export type WireDocument = { url: string; name: string; size?: number; mime: string };

export function buildDocumentWire(url: string, name: string, size?: number): string {
  const s = size && size > 0 ? `&s=${Math.floor(size)}` : '';
  const sealed = parseEncryptedMedia(url);
  return `${url.split('#')[0]}#hcfile=1&n=${encodeURIComponent(safeFileName(name))}${s}${sealed ? `&k=${sealed.key}` : ''}`;
}

/** The whole message must be one marked URL naming an allowed document; anything else stays text. */
export function parseDocumentWire(text: string | null | undefined): WireDocument | null {
  const m = /^(https?:\/\/[^\s#]+)#hcfile=1&n=([^\s&]+)(?:&s=(\d{1,12}))?(?:&k=([\w-]{43}))?$/.exec(String(text ?? '').trim());
  if (!m) return null;
  let name: string;
  try {
    name = safeFileName(decodeURIComponent(m[2]!));
  } catch {
    return null;
  }
  const mime = DOCUMENT_TYPES[extensionOfName(name)];
  if (!mime) return null;
  const url = m[4] ? buildEncryptedMedia({ url: m[1]!, key: m[4], size: Number(m[3] ?? 0), ext: extensionOfName(name) }) : m[1]!;
  return { url, name, mime, ...(m[3] ? { size: Number(m[3]) } : {}) };
}

/** Our own CDN hosts (the backend's CDN_BASE_URLS). Keep in step with it. */
export const DOCUMENT_HOSTS = ['cdn.hopenity.com', 'hopenity.nikolacdn.com', 'hopenitymedia.b-cdn.net', 'api.nikolacdn.com'];

/**
 * The address comes from another person: download only over https, from our CDN,
 * a path that ends in an allowed document extension.
 */
export function isTrustedDocumentUrl(link: string): boolean {
  // An encrypted document has no readable type on the server; its name was already checked against the allowed ones.
  const sealed = parseEncryptedMedia(link);
  const url = sealed?.url ?? link;
  const m = /^https:\/\/([a-z0-9.-]+)(?::443)?(\/[^?#\\\s]*)(?:\?[^#\s]*)?$/i.exec(url);
  if (!m) return false;
  return DOCUMENT_HOSTS.includes(m[1]!.toLowerCase()) && !!DOCUMENT_TYPES[sealed ? sealed.ext : extensionOfName(m[2]!)];
}

const DEFAULT_CDN_BASE_URL = 'https://hopenity.nikolacdn.com';
const CDN_BASE_URLS = [DEFAULT_CDN_BASE_URL, 'https://cdn.hopenity.com'];
const CDN_TAG = /^cdn(\d+):(.+)$/i;

/** Hopenity's resolveImageUrl: absolute URLs as they are; a relative (or `cdnN:` tagged) path on its CDN. */
export function resolveImageUrl(url: string | null | undefined, cdnNo?: number | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  let path = trimmed;
  let no = Number(cdnNo) || 1;
  const tag = CDN_TAG.exec(trimmed);
  if (tag) {
    no = Number(tag[1]) || 1;
    path = tag[2];
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return path;
  const cdn = CDN_BASE_URLS[no - 1] ?? DEFAULT_CDN_BASE_URL;
  return `${cdn}${path.startsWith('/') ? path : `/${path}`}`;
}

/** The same file on the other CDN: a record without its `cdn_no` points at the wrong one. Null for other addresses. */
export function otherCdnUrl(url: string | null | undefined): string | null {
  const i = CDN_BASE_URLS.findIndex(b => url?.startsWith(`${b}/`));
  return i < 0 ? null : CDN_BASE_URLS[1 - i]! + url!.slice(CDN_BASE_URLS[i]!.length);
}

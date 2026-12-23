/** The link of an end-to-end encrypted file; see encryptedMedia.ts. No native code, so previews can use it too. */
export type EncryptedMedia = { url: string; key: string; size: number; ext: string };

export function parseEncryptedMedia(link: string | null | undefined): EncryptedMedia | null {
  const m = /^(https:\/\/[^\s#]+)#hce=([\w-]{43})\.(\d{1,12})\.([a-z0-9]{1,5})$/.exec(String(link ?? '').trim());
  return m ? { url: m[1]!, key: m[2]!, size: Number(m[3]), ext: m[4]! } : null;
}

/** Where our files are served from: the server may answer an upload with only the path. */
const HOSTS = ['https://cdn.hopenity.com', 'https://hopenity.nikolacdn.com'];

/** The full address of an uploaded file. */
export function fullFileUrl(url: string): string {
  const u = url.trim().replace(/^cdn2:/i, '');
  if (/^https:\/\//.test(u)) return u;
  return /^cdn1:/i.test(u) ? `${HOSTS[1]}/${u.slice(5).replace(/^\/+/, '')}` : `${HOSTS[0]}/${u.replace(/^\/+/, '')}`;
}

/** Every address a file may be at, the likely one first. */
export function fileUrlCandidates(url: string): string[] {
  const host = HOSTS.find(h => url.startsWith(`${h}/`));
  return host ? [url, ...HOSTS.filter(h => h !== host).map(h => h + url.slice(host.length))] : [url];
}

export function buildEncryptedMedia(m: EncryptedMedia): string {
  return `${fullFileUrl(m.url).split('#')[0]}#hce=${m.key}.${Math.floor(m.size)}.${m.ext}`;
}

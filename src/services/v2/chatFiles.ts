/**
 * Documents shared in a chat: recognising them, listing them from the messages
 * API, and downloading one to the cache to open or share it.
 */
import RNFS from 'react-native-fs';
import Share from 'react-native-share';
import { fetchHopenityChatMessages } from '../chatService';

export type ChatFile = {
  id: string;
  name: string;
  url: string;
  size?: number;
  mime?: string;
  createdAt?: string;
};

export type FileKind = 'pdf' | 'doc' | 'sheet' | 'slides' | 'text' | 'archive' | 'image' | 'audio' | 'video' | 'other';

const KIND_BY_EXTENSION: Record<string, FileKind> = {
  pdf: 'pdf',
  doc: 'doc', docx: 'doc', odt: 'doc', rtf: 'doc',
  xls: 'sheet', xlsx: 'sheet', csv: 'sheet', ods: 'sheet',
  ppt: 'slides', pptx: 'slides', odp: 'slides',
  txt: 'text', md: 'text',
  zip: 'archive', rar: 'archive', '7z': 'archive',
  jpg: 'image', jpeg: 'image', png: 'image', gif: 'image', webp: 'image', heic: 'image',
  mp3: 'audio', m4a: 'audio', wav: 'audio', aac: 'audio', ogg: 'audio',
  mp4: 'video', mov: 'video', mkv: 'video', webm: 'video',
};

export function extensionOfName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function fileKind(name: string, mime?: string): FileKind {
  const byName = KIND_BY_EXTENSION[extensionOfName(name)];
  if (byName) return byName;
  const m = (mime ?? '').toLowerCase();
  if (m === 'application/pdf') return 'pdf';
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('audio/')) return 'audio';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('text/')) return 'text';
  return 'other';
}

/** The name comes from another person: no paths, no control characters, bounded length. */
export function safeFileName(name: string): string {
  const base = (name.split(/[/\\]/).pop() ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f<>:"|?*#%]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  if (!base) return 'file';
  if (base.length <= 80) return base;
  const ext = extensionOfName(base).slice(0, 10);
  return ext ? `${base.slice(0, 79 - ext.length)}.${ext}` : base.slice(0, 80);
}

/** A raw API message row as a shared file, or null when it is anything else. */
export function chatFileFromMessage(raw: Record<string, unknown>): ChatFile | null {
  const type = String(raw.messageType ?? raw.type ?? raw.kind ?? '').toLowerCase();
  if (type !== 'file' || raw.deleted === true || raw.deletedAt || raw.deleted_at) return null;
  const meta = (raw.meta ?? raw.metadata ?? {}) as Record<string, unknown>;
  const text = (...keys: string[]) => {
    for (const k of keys) {
      const v = meta[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return '';
  };
  const url = text('url', 'remoteUri');
  if (!/^https?:\/\//i.test(url) || raw.id == null) return null;
  const size = [meta.size, meta.bytes].find(v => typeof v === 'number' && Number.isFinite(v)) as number | undefined;
  return {
    id: String(raw.id),
    name: text('name', 'fileName', 'filename') || 'File',
    url,
    size,
    mime: text('mime', 'mimeType') || undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
  };
}

const PAGE_LIMIT = 50;
const PAGES_PER_LOAD = 5;

/**
 * There is no files endpoint, so this walks the message history. Each call reads
 * up to PAGES_PER_LOAD pages and stops early once it has found something.
 * `nextBefore` is null when the history is exhausted.
 */
export async function fetchChatFiles(
  chatId: string,
  token: string,
  useV2: boolean,
  before?: number | string,
): Promise<{ files: ChatFile[]; nextBefore: number | string | null }> {
  const files: ChatFile[] = [];
  let cursor = before;
  for (let page = 0; page < PAGES_PER_LOAD; page += 1) {
    const res = await fetchHopenityChatMessages(chatId, token, { limit: PAGE_LIMIT, before: cursor, isGroup: useV2 });
    const rows = res.messages as unknown as Record<string, unknown>[];
    for (const row of rows) {
      const file = chatFileFromMessage(row);
      if (file) files.push(file);
    }
    const oldest = rows.reduce<number | null>((min, r) => {
      const id = Number(r.id);
      return Number.isFinite(id) && (min === null || id < min) ? id : min;
    }, null);
    const next = res.pagination?.nextBefore ?? oldest;
    const more = res.pagination?.hasMore ?? rows.length >= PAGE_LIMIT;
    // `next === cursor` would fetch the same page forever.
    cursor = more && next != null && next !== cursor ? next : undefined;
    if (cursor === undefined || files.length > 0) break;
  }
  // Newest first, whichever order the server used within a page.
  files.sort((a, b) => Number(b.id) - Number(a.id));
  return { files, nextBefore: cursor ?? null };
}

function hashOf(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
}

/** Download to the cache (once), then hand it to the system sheet to open, save or share. */
export async function openChatFile(file: { url: string; name: string; mime?: string }): Promise<void> {
  if (!/^https?:\/\//i.test(file.url)) throw new Error('Unsupported file address');
  const name = safeFileName(file.name);
  const dir = `${RNFS.CachesDirectoryPath}/chatfiles/${hashOf(file.url)}`;
  const path = `${dir}/${name}`;
  if (!(await RNFS.exists(path))) {
    await RNFS.mkdir(dir);
    const partial = `${path}.part`;
    try {
      const result = await RNFS.downloadFile({ fromUrl: file.url, toFile: partial }).promise;
      if (result.statusCode !== 200) throw new Error(`Download failed (${result.statusCode})`);
      await RNFS.moveFile(partial, path);
    } catch (e) {
      await RNFS.unlink(partial).catch(() => {});
      throw e;
    }
  }
  await Share.open({
    url: `file://${path}`,
    type: file.mime,
    filename: name,
    useInternalStorage: true,
    failOnCancel: false,
  });
}

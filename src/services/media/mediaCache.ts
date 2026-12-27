import RNFS from 'react-native-fs';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * Story videos and music kept on the phone, so the next ones start at once. Pictures do not need this:
 * the image library keeps them itself. Files go after two days (a story lives for one), or sooner when space runs short.
 */
const DIR = `${RNFS.CachesDirectoryPath}/hcstory`;
const MAX_FILE = 30 * 1024 * 1024;
const MAX_ALL = 200 * 1024 * 1024;
const MAX_AGE_MS = 48 * 3600_000;

const have = new Set<string>();
let ready: Promise<void> | null = null;
let queue: string[] = [];
let running: { url: string; stop: () => void } | null = null;
const MAX_WAIT_MS = 90_000;

/** File name for a link, or null when it cannot be kept (a stream, or an unknown type the player would refuse from disk). */
export function mediaFileName(url: string): string | null {
  const ext = /^https?:\/\/[^?#]+\.(mp4|mov|m4v|mp3|m4a|aac|wav)(?:[?#]|$)/i.exec(url)?.[1];
  if (!ext) return null;
  const id = Array.from(sha256(new TextEncoder().encode(url)).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
  return `${id}.${ext.toLowerCase()}`;
}

/** What is on disk, after old, unfinished and extra files are gone. */
async function open(): Promise<void> {
  await RNFS.mkdir(DIR);
  const files = (await RNFS.readDir(DIR)).map(f => ({ ...f, at: f.mtime ? new Date(f.mtime).getTime() : 0, bytes: Number(f.size) || 0 }));
  files.sort((a, b) => b.at - a.at);
  let total = 0;
  for (const f of files) {
    total += f.bytes;
    if (f.name.endsWith('.part') || Date.now() - f.at > MAX_AGE_MS || total > MAX_ALL) await RNFS.unlink(f.path).catch(() => undefined);
    else have.add(f.name);
  }
}
const start = () => (ready ??= open().catch(() => undefined));

/** The copy on this phone, or the link itself. */
export function cachedMedia(url: string): string {
  const name = mediaFileName(url);
  return name && have.has(name) ? `file://${DIR}/${name}` : url;
}

/** The kept copy does not play: forget it. */
export function dropMedia(url: string): void {
  const name = mediaFileName(url);
  if (name && have.delete(name)) RNFS.unlink(`${DIR}/${name}`).catch(() => undefined);
}

/**
 * Fetch these, in this order, one at a time. A new list replaces the old one, and a download that is no longer on it
 * stops: the story being watched gets the connection.
 */
export function keepMedia(urls: string[]): void {
  queue = [...new Set(urls)];
  if (running && !queue.includes(running.url)) running.stop();
  void run();
}

async function run(): Promise<void> {
  await start();
  if (running) return;
  const url = queue.shift();
  if (!url) return;
  const name = mediaFileName(url);
  if (name && !have.has(name)) {
    const part = `${DIR}/${name}.part`;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // On iPhone a download that is stopped, or loses the connection, never settles by itself. This one does.
      let giveUp: (e: Error) => void = () => undefined;
      const stopped = new Promise<never>((_, no) => { giveUp = no; });
      const stop = () => { RNFS.stopDownload(jobId); giveUp(new Error('stopped')); };
      const { jobId, promise } = RNFS.downloadFile({
        fromUrl: url,
        toFile: part,
        begin: r => { if (r.contentLength > MAX_FILE) stop(); },
      });
      running = { url, stop };
      timer = setTimeout(stop, MAX_WAIT_MS);
      const done = await Promise.race([promise, stopped]);
      if (done.statusCode !== 200) throw new Error(`HTTP ${done.statusCode}`);
      await RNFS.moveFile(part, `${DIR}/${name}`);
      have.add(name);
    } catch {
      // Stopped or failed: the story plays from its link, as before.
      await RNFS.unlink(part).catch(() => undefined);
    }
    clearTimeout(timer);
    running = null;
  }
  void run();
}

export async function mediaCacheSize(): Promise<number> {
  try { return (await RNFS.readDir(DIR)).reduce((n, f) => n + (Number(f.size) || 0), 0); } catch { return 0; }
}

export async function clearMediaCache(): Promise<void> {
  queue = [];
  running?.stop();
  have.clear();
  await RNFS.unlink(DIR).catch(() => undefined);
  ready = null;
}

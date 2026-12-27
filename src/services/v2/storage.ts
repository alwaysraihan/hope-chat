import { Platform } from 'react-native';
import RNFS from 'react-native-fs';
import FastImage from '@d11/react-native-fast-image';
import { clearMediaCache, mediaCacheSize } from '../media/mediaCache';

/**
 * Adapter for Data and storage. Sizes are real: files HopeChat keeps in this
 * phone's cache folder (downloads and voice recordings), sorted into three
 * groups by name. Clearing removes only the copy on this phone.
 */
export type StorageKey = 'media' | 'voice' | 'files';
export type StorageCategory = { key: StorageKey; bytes: number };

const MEDIA = /\.(jpe?g|png|gif|webp|heic|heif|mp4|mov|m4v|3gp)$/i;
const VOICE = /^voice_|\.(m4a|aac|mp3|wav|caf|ogg|opus)$/i;
/** Only files HopeChat itself downloaded (useMediaDownload names them `<base>_<ms>.<ext>`).
 * Anything else in the shared cache folder belongs to other libraries: never count or delete it. */
const OWN_FILE = /_\d{12,}\.[a-z0-9]{1,5}$/i;

export function classifyFile(name: string): StorageKey | null {
  if (VOICE.test(name)) return 'voice';
  if (MEDIA.test(name)) return 'media';
  if (OWN_FILE.test(name)) return 'files';
  return null;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${Math.round(n / (1024 * 1024))} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

async function cacheFiles() {
  const items = await RNFS.readDir(RNFS.CachesDirectoryPath);
  return items.filter(i => i.isFile());
}

/** Where FastImage (SDWebImage on iOS, Glide on Android) keeps chat photos. */
function imageCacheDir(): string {
  return Platform.OS === 'ios'
    ? `${RNFS.CachesDirectoryPath}/com.hackemist.SDImageCache`
    : `${RNFS.CachesDirectoryPath}/image_manager_disk_cache`;
}

async function dirSize(path: string): Promise<number> {
  let total = 0;
  try {
    for (const item of await RNFS.readDir(path)) {
      total += item.isDirectory() ? await dirSize(item.path) : Number(item.size) || 0;
    }
  } catch {
    /* missing folder: nothing cached yet */
  }
  return total;
}

/** Biggest first. */
export async function getStorageUsage(): Promise<StorageCategory[]> {
  const totals: Record<StorageKey, number> = { media: 0, voice: 0, files: 0 };
  try {
    for (const f of await cacheFiles()) {
      const k = classifyFile(f.name);
      if (k) totals[k] += Number(f.size) || 0;
    }
  } catch {
    /* unreadable cache folder: report zero */
  }
  // Photos shown in chats are cached by the image library, in its own folder.
  totals.media += (await dirSize(imageCacheDir())) + (await mediaCacheSize());
  return (Object.keys(totals) as StorageKey[])
    .map(key => ({ key, bytes: totals[key] }))
    .sort((a, b) => b.bytes - a.bytes);
}

export async function clearStorageCategory(key: StorageKey): Promise<void> {
  if (key === 'media') {
    // Let the image library clear its own cache so its index stays consistent.
    await FastImage.clearDiskCache().catch(() => undefined);
    await clearMediaCache();
  }
  for (const f of await cacheFiles()) {
    if (classifyFile(f.name) === key) await RNFS.unlink(f.path).catch(() => undefined);
  }
}

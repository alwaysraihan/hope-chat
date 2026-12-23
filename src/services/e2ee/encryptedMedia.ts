/**
 * End-to-end encrypted photos, videos, voice messages and documents.
 *
 * The phone encrypts the file with a random key of its own (HCF1, native: HopeChatSecure), uploads the result, and sends
 *   https://cdn/…/x.bin#hce=<key>.<size>.<ext>
 * inside the end-to-end encrypted message. What follows `#` is never part of a web request, so the server stores a file
 * it cannot open. The ending keeps the extension, so everything that tells a photo from a video by its link still works.
 *
 * Only sent when every device in the chat can open it (protocol >= 4, see peerSession/groupSenderKeys), and never under
 * the older message key, which the server could work out.
 */
import { useEffect, useState } from 'react';
import { NativeModules } from 'react-native';
import RNFS from 'react-native-fs';
import { randomBytes } from '@noble/hashes/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { stripLocation } from '../media/stripLocation';
import { b64 } from './identity';
import { buildEncryptedMedia, fileUrlCandidates, fullFileUrl, parseEncryptedMedia, type EncryptedMedia } from './mediaLink';

type Native = {
  encryptFile(from: string, to: string, key: string): Promise<boolean>;
  decryptFile(from: string, to: string, key: string): Promise<boolean>;
};
const native = (): Native | undefined => NativeModules.HopeChatSecure as Native | undefined;

const toUrlSafe = (s: string) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromUrlSafe = (s: string) => `${s.replace(/-/g, '+').replace(/_/g, '/')}=`;

export { buildEncryptedMedia, parseEncryptedMedia, type EncryptedMedia };

export const canEncryptFiles = (): boolean => typeof native()?.encryptFile === 'function';

const DIR = `${RNFS.CachesDirectoryPath}/hcmedia`;
const pathOf = (uri: string) => (uri.startsWith('file://') ? decodeURIComponent(uri.slice(7)) : uri);

function cachePath(m: EncryptedMedia): string {
  const id = Array.from(sha256(new TextEncoder().encode(`${m.url}#${m.key}`)).slice(0, 16), b => b.toString(16).padStart(2, '0'));
  return `${DIR}/${id.join('')}.${m.ext}`;
}

export type SealedFile = {
  path: string;
  /** The link to send once the file is at `url`. Also keeps our own copy, so we never download what we just sent. */
  finish(url: string): Promise<string>;
  discard(): Promise<void>;
};

/** Encrypt a copy of the file, without its GPS position. The original is not touched. */
export async function sealFile(uri: string, ext: string): Promise<SealedFile> {
  const n = native();
  if (!n) throw new Error('file-encryption-unavailable');
  const base = `${DIR}/out_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const plain = `${base}.${ext}`;
  const path = `${base}.hcf`;
  const drop = (p: string) => RNFS.unlink(p).catch(() => undefined);
  try {
    await RNFS.mkdir(DIR);
    await RNFS.copyFile(pathOf(uri), plain);
    await stripLocation(plain);
    const key = b64(randomBytes(32));
    const size = Number((await RNFS.stat(plain)).size);
    await n.encryptFile(plain, path, key);
    return {
      path,
      async finish(url) {
        const m = { url: fullFileUrl(url), key: toUrlSafe(key), size, ext };
        await RNFS.moveFile(plain, cachePath(m)).catch(() => undefined);
        await drop(path);
        return buildEncryptedMedia(m);
      },
      async discard() {
        await drop(path);
        await drop(plain);
      },
    };
  } catch (e) {
    await drop(path);
    await drop(plain);
    throw e;
  }
}

const opening = new Map<string, Promise<string>>();

/** Download and decrypt once; the path of the readable file. Throws when it is missing or was changed on the way. */
export function openEncryptedMedia(link: string, onProgress?: (fraction: number) => void): Promise<string> {
  const m = parseEncryptedMedia(link);
  if (!m) return Promise.reject(new Error('not-encrypted-media'));
  const path = cachePath(m);
  const running = opening.get(path);
  if (running) return running;
  const job = (async () => {
    if (await RNFS.exists(path)) return path;
    const n = native();
    if (!n) throw new Error('file-encryption-unavailable');
    const download = `${path}.hcf`;
    try {
      await RNFS.mkdir(DIR);
      let statusCode = 0;
      for (const fromUrl of fileUrlCandidates(m.url)) {
        ({ statusCode } = await RNFS.downloadFile({
          fromUrl,
          toFile: download,
          progressDivider: 5,
          ...(onProgress ? { progress: r => { if (r.contentLength > 0) onProgress(r.bytesWritten / r.contentLength); } } : {}),
        }).promise);
        if (statusCode < 400) break;
      }
      if (statusCode !== 200) throw new Error(`download-failed ${statusCode}`);
      await n.decryptFile(download, path, fromUrlSafe(m.key));
      return path;
    } finally {
      await RNFS.unlink(download).catch(() => undefined);
    }
  })().finally(() => opening.delete(path));
  opening.set(path, job);
  return job;
}

export type MediaSource = { uri: string; status: 'ready' | 'loading' | 'failed'; retry: () => void };

/** What to hand to <Image>/<Video>: ordinary links pass straight through, encrypted ones once they are readable. */
export function useMediaSource(link: string | null | undefined, enabled = true): MediaSource {
  const encrypted = !!parseEncryptedMedia(link);
  const [opened, setOpened] = useState<{ link: string; uri: string | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!encrypted || !enabled || !link) return;
    let alive = true;
    openEncryptedMedia(link).then(
      path => alive && setOpened({ link, uri: `file://${path}` }),
      () => alive && setOpened({ link, uri: null }),
    );
    return () => { alive = false; };
  }, [link, encrypted, enabled, attempt]);
  const retry = () => { setOpened(null); setAttempt(a => a + 1); };
  if (!encrypted) return { uri: link ?? '', status: 'ready', retry };
  if (opened?.link !== link) return { uri: '', status: 'loading', retry };
  return opened?.uri ? { uri: opened.uri, status: 'ready', retry } : { uri: '', status: 'failed', retry };
}

/** Sign-out: no readable copies stay behind. */
export async function clearEncryptedMedia(): Promise<void> {
  await RNFS.unlink(DIR).catch(() => undefined);
}

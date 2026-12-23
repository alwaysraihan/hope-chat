/**
 * Picking, downloading, saving and sharing chat documents. Files are only ever
 * stored and handed to a viewer or the system sheet; nothing here runs them.
 */
import { openEncryptedMedia, parseEncryptedMedia } from '../e2ee/encryptedMedia';
import { useEffect, useSyncExternalStore } from 'react';
import RNFS from 'react-native-fs';
import Share from 'react-native-share';
import {
  DOCUMENT_TYPES,
  extensionOfName,
  isTrustedDocumentUrl,
  safeFileName,
  validateDocument,
  type DocumentProblem,
} from './documentWire';

export type PickedDocument = { uri: string; name: string; size: number; mime: string };

export type PickResult =
  | { status: 'picked'; document: PickedDocument }
  | { status: 'cancelled' }
  | { status: 'rejected'; reason: DocumentProblem | 'unreadable' };

export const filePathOf = (uri: string) => (uri.startsWith('file:') ? decodeURIComponent(uri.replace(/^file:\/\//, '')) : uri);
export const fileUriOf = (path: string) => `file://${encodeURI(path).replace(/#/g, '%23').replace(/\?/g, '%3F')}`;

// Lazy: the native module only exists in a device build.
const picker = () => require('@react-native-documents/picker') as typeof import('@react-native-documents/picker');

const wasCancelled = (e: unknown) => {
  const { errorCodes, isErrorWithCode } = picker();
  return isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED;
};

/** One document from the system picker, copied into the cache so it stays readable. */
export async function pickDocument(): Promise<PickResult> {
  const { pick, keepLocalCopy, types } = picker();
  try {
    const [file] = await pick({ type: [types.pdf, types.docx, types.xlsx, types.pptx, types.plainText, types.csv].flat() });
    const name = safeFileName(file.name ?? '');
    const early = validateDocument(name, file.size);
    if (early) return { status: 'rejected', reason: early };
    // Its own folder per pick, so a later file of the same name cannot replace one that is still uploading.
    const [copy] = await keepLocalCopy({ files: [{ uri: file.uri, fileName: name }], destination: 'cachesDirectory' });
    if (copy.status !== 'success') return { status: 'rejected', reason: 'unreadable' };
    const { size } = await RNFS.stat(filePathOf(copy.localUri));
    const late = validateDocument(name, Number(size));
    if (late) return { status: 'rejected', reason: late };
    return {
      status: 'picked',
      document: { uri: copy.localUri, name, size: Number(size), mime: DOCUMENT_TYPES[extensionOfName(name)]! },
    };
  } catch (e) {
    return wasCancelled(e) ? { status: 'cancelled' } : { status: 'rejected', reason: 'unreadable' };
  }
}

/* ───────── Downloads ───────── */

export type DownloadState =
  /** `refused`: the address is not one of ours, so it was never requested. */
  | { status: 'idle' | 'refused' | 'failed' }
  | { status: 'downloading'; percent: number }
  | { status: 'done'; path: string };

const IDLE: DownloadState = { status: 'idle' };
const states = new Map<string, DownloadState>();
const jobs = new Map<string, number>();
const listeners = new Set<() => void>();
const set = (url: string, state: DownloadState) => {
  states.set(url, state);
  listeners.forEach(l => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

function hashOf(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
}

const cachePathOf = (url: string, name: string) => `${RNFS.CachesDirectoryPath}/chatfiles/${hashOf(url)}/${safeFileName(name)}`;

/** Download state of one file; also notices a copy already in the cache. */
export function useDownloadState(url: string, name: string): DownloadState {
  const state = useSyncExternalStore(subscribe, () => states.get(url) ?? IDLE);
  useEffect(() => {
    if (!url || states.has(url)) return;
    const path = cachePathOf(url, name);
    RNFS.exists(path)
      .then(found => {
        if (found && !states.has(url)) set(url, { status: 'done', path });
      })
      .catch(() => undefined);
  }, [url, name]);
  return state;
}

/** Fetch into the cache once. Resolves with where it ended up. */
export async function downloadDocument(url: string, name: string): Promise<DownloadState> {
  const current = states.get(url);
  if (current?.status === 'downloading') return current;
  if (!isTrustedDocumentUrl(url)) {
    set(url, { status: 'refused' });
    return states.get(url)!;
  }
  const path = cachePathOf(url, name);
  const partial = `${path}.part`;
  let job: number | undefined;
  try {
    set(url, { status: 'downloading', percent: 0 });
    if (await RNFS.exists(path)) {
      set(url, { status: 'done', path });
      return states.get(url)!;
    }
    await RNFS.mkdir(path.slice(0, path.lastIndexOf('/')));
    if (parseEncryptedMedia(url)) {
      const opened = await openEncryptedMedia(url, f => set(url, { status: 'downloading', percent: Math.min(99, Math.floor(f * 100)) }));
      await RNFS.copyFile(opened, path);
      set(url, { status: 'done', path });
      return states.get(url)!;
    }
    const task = RNFS.downloadFile({
      fromUrl: url,
      toFile: partial,
      progressDivider: 2,
      progress: r => {
        if (jobs.get(url) !== job || r.contentLength <= 0) return;
        set(url, { status: 'downloading', percent: Math.min(99, Math.floor((r.bytesWritten / r.contentLength) * 100)) });
      },
    });
    job = task.jobId;
    jobs.set(url, job);
    const result = await task.promise;
    if (jobs.get(url) !== job) throw new Error('cancelled');
    if (result.statusCode !== 200) throw new Error('download-failed');
    await RNFS.moveFile(partial, path);
    set(url, { status: 'done', path });
  } catch {
    await RNFS.unlink(partial).catch(() => undefined);
    // A cancel has already put the state back to idle.
    if (job === undefined || jobs.get(url) === job) set(url, { status: 'failed' });
  } finally {
    if (job !== undefined && jobs.get(url) === job) jobs.delete(url);
  }
  return states.get(url) ?? IDLE;
}

export function cancelDownload(url: string): void {
  const job = jobs.get(url);
  if (job === undefined) return;
  jobs.delete(url);
  RNFS.stopDownload(job);
  set(url, IDLE);
}

/* ───────── Save and share ───────── */

/** "Save to Files" on iPhone, the system save dialog on Android. False when the user backs out. */
export async function saveDocument(path: string, name: string, mime?: string): Promise<boolean> {
  try {
    const [result] = await picker().saveDocuments({ sourceUris: [fileUriOf(path)], fileName: name, mimeType: mime, copy: true });
    if (result?.error) throw new Error(result.error);
    return true;
  } catch (e) {
    if (wasCancelled(e)) return false;
    throw e;
  }
}

export async function shareDocument(path: string, name: string, mime?: string): Promise<void> {
  await Share.open({ url: fileUriOf(path), type: mime, filename: name, useInternalStorage: true, failOnCancel: false });
}

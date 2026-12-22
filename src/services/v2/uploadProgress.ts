/**
 * Upload progress and cancel, keyed by the optimistic message id.
 *
 * Kept outside the message list on purpose: progress ticks many times a second,
 * and writing it into messages would re-render the whole thread each time.
 */
import { useSyncExternalStore } from 'react';

type Entry = { percent: number; controller: AbortController };

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function startUpload(id: string): AbortSignal {
  const controller = new AbortController();
  entries.set(id, { percent: 0, controller });
  emit();
  return controller.signal;
}

/** `fraction` is 0..1. Only whole-percent changes notify. */
export function setUploadProgress(id: string, fraction: number): void {
  const e = entries.get(id);
  if (!e || !Number.isFinite(fraction)) return;
  const percent = Math.min(100, Math.max(0, Math.floor(fraction * 100)));
  if (percent <= e.percent) return;
  e.percent = percent;
  emit();
}

export function cancelUpload(id: string): void {
  const e = entries.get(id);
  if (!e) return;
  entries.delete(id);
  e.controller.abort();
  emit();
}

/** The signal of an upload that is registered (queued or running), or null if it was cancelled. */
export function getUploadSignal(id: string): AbortSignal | null {
  return entries.get(id)?.controller.signal ?? null;
}

export function finishUpload(id: string): void {
  if (entries.delete(id)) emit();
}

/** Percent 0..100 while uploading and cancellable, otherwise null. */
export function getUploadPercent(id: string): number | null {
  return entries.get(id)?.percent ?? null;
}

export function useUploadPercent(id: string): number | null {
  return useSyncExternalStore(subscribe, () => getUploadPercent(id));
}

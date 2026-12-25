/**
 * Durable store for "the person declined on the call notification".
 *
 * Decline runs without opening the app, and Android may end that process right after. The app reads
 * this when it next opens, to write the missed-call row.
 */
import { createMMKV, type MMKV } from 'react-native-mmkv';

let _store: MMKV | null = null;
function store(): MMKV | null {
  try {
    if (!_store) _store = createMMKV({ id: 'hopechat-pending-call-action-v1' });
    return _store;
  } catch {
    return null;
  }
}

const K_REJECT = 'reject_json';

/** Stale actions must never resurrect a long-dead call. */
const MAX_AGE_MS = 2 * 60 * 1000;

function write(key: string, json: string): void {
  try {
    store()?.set(key, JSON.stringify({ at: Date.now(), json }));
  } catch {
    /* best-effort */
  }
}

function readAndClear(key: string): string | null {
  try {
    const s = store();
    const raw = s?.getString(key);
    if (!raw) return null;
    // MMKV v4 has no delete(); an empty string is treated as "no value" on read.
    s?.set(key, '');
    const parsed = JSON.parse(raw) as { at?: number; json?: string };
    if (!parsed?.json) return null;
    if (typeof parsed.at === 'number' && Date.now() - parsed.at > MAX_AGE_MS) {
      return null;
    }
    return parsed.json;
  } catch {
    return null;
  }
}

export function writePendingReject(json: string): void {
  write(K_REJECT, json);
}
export function readPendingReject(): string | null {
  return readAndClear(K_REJECT);
}

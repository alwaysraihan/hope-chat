import { useSyncExternalStore } from 'react';
import { createMMKV } from 'react-native-mmkv';
import { fetchChirkutInbox } from './chirkutService';

/**
 * The চিরকুট tab's badge: unread notes, plus a "NEW" tag until the person opens
 * the tab once. One small store so the tab bar re-renders only when these
 * change, not with the chat list.
 */
type BadgeState = { unread: number; isNew: boolean };

let _kv: ReturnType<typeof createMMKV> | null = null;
function kv() {
  if (!_kv) _kv = createMMKV({ id: 'hopechat-chirkut-badge-v1' });
  return _kv;
}
const SEEN_KEY = 'tab-seen';

function readSeen(): boolean {
  try {
    return kv().getBoolean(SEEN_KEY) === true;
  } catch {
    return false;
  }
}

let state: BadgeState = { unread: 0, isNew: !readSeen() };
const listeners = new Set<() => void>();

function set(next: Partial<BadgeState>) {
  const merged = { ...state, ...next };
  if (merged.unread === state.unread && merged.isNew === state.isNew) return;
  state = merged;
  listeners.forEach(l => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useChirkutBadge(): BadgeState {
  return useSyncExternalStore(subscribe, () => state);
}

export function setChirkutUnread(unread: number) {
  set({ unread: Math.max(0, unread | 0) });
}

/** First visit to the tab: the NEW tag goes away for good. */
export function markChirkutTabSeen() {
  if (!state.isNew) return;
  try {
    kv().set(SEEN_KEY, true);
  } catch {
    /* best-effort */
  }
  set({ isNew: false });
}

let inFlight = false;
/** Cheap refresh (one row) for the badge; safe to call on every focus. */
export function refreshChirkutUnread(token: string | null | undefined, pageId?: string | number | null) {
  if (!token || inFlight) return;
  inFlight = true;
  fetchChirkutInbox(token, { pageId: pageId ?? null, limit: 1 })
    .then(r => setChirkutUnread(r.unread))
    .catch(() => undefined)
    .finally(() => {
      inFlight = false;
    });
}

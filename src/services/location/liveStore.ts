/**
 * Live location: this phone's running shares, and what others are sharing.
 *
 * Updates are sent only while HopeChat is running: moved more than 25 m, or a heartbeat (see geo.shouldSendUpdate).
 * Nothing is persisted, so killing the app stops sending; the server ends the share at its expiry.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, type NativeEventSubscription } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { callSocket } from '../callSocket';
import { cachePlaintext } from '../e2ee/sessionStore';
import { isOldChatRef, liveBase, liveChatRef, startLiveShare, stopLiveShare, type LivePlan } from '../v2/interactive';
import { enc, v2Request } from '../v2/v2Http';
import { liveEnded, locationText, newShareKey, parseTime, sealPosition, shouldSendUpdate, type LatLng } from './geo';
import { isPrecise, toLatLng } from './locate';

type Update = { shareId: string; ciphertext?: string; lat?: number; lng?: number; at: number };
/** `ends`: when each listed share runs out. Messages of the older chats do not carry it themselves. */
type ChatShares = { fetchedAt: number; byMessage: Map<string, string>; ends: Map<string, number> };
type Mine = { chatId: string; messageId: string; expiresAt: number; current: LatLng; stopWatching: () => void };

const mine = new Map<string, Mine>();
const chats = new Map<string, ChatShares>();
const updates = new Map<string, Update>();
const stopped = new Set<string>();
const loading = new Set<string>();
const subscribers = new Set<() => void>();
let version = 0;
let unsubscribeSocket: (() => void) | null = null;

function changed() {
  version++;
  subscribers.forEach(f => f());
}

function listenSocket() {
  if (unsubscribeSocket) return;
  unsubscribeSocket = callSocket.onLocationEvent((event, d) => {
    const shareId = String(d.shareId ?? '');
    if (!shareId) return;
    if (event === 'location:update') {
      updates.set(shareId, {
        shareId,
        ciphertext: typeof d.ciphertext === 'string' ? d.ciphertext : undefined,
        lat: typeof d.lat === 'number' ? d.lat : undefined,
        lng: typeof d.lng === 'number' ? d.lng : undefined,
        at: Date.now(),
      });
      changed();
    } else if (event === 'location:stopped') {
      stopped.add(shareId);
      endLocal(shareId);
      changed();
    } else {
      void loadShares(liveChatRef(String(d.chatId ?? ''), d.chatKind === 'DM_V1'), true);
    }
  });
}

/** Active shares of a chat: maps each live message to its share id. Throttled; `force` after a socket "started". */
export async function loadShares(chatId: string, force = false): Promise<void> {
  if (!chatId || chatId === 'v1:' || loading.has(chatId)) return;
  if (!force && Date.now() - (chats.get(chatId)?.fetchedAt ?? 0) < 30_000) return;
  loading.add(chatId);
  try {
    const startedAt = Date.now();
    const r = await v2Request('GET', liveBase(chatId));
    if (!r.ok || !Array.isArray(r.data)) return;
    const byMessage = new Map<string, string>();
    const ends = new Map<string, number>();
    for (const s of r.data) {
      if (s?.messageId == null) continue;
      byMessage.set(String(s.messageId), String(s.id));
      const end = parseTime(s.expiresAt);
      if (end != null) ends.set(String(s.messageId), end);
    }
    // Keep the ids of shares that have left the list, so their bubbles can still be matched to stop events.
    const before = chats.get(chatId)?.byMessage;
    before?.forEach((shareId, messageId) => {
      if (!byMessage.has(messageId)) stopped.add(shareId);
    });
    chats.set(chatId, { fetchedAt: startedAt, byMessage, ends });
    changed();
  } finally {
    loading.delete(chatId);
  }
}

function endLocal(shareId: string) {
  const m = mine.get(shareId);
  if (!m) return;
  mine.delete(shareId);
  m.stopWatching();
}

function watch(chatId: string, shareId: string, key: string | null, expiresAt: number, first: LatLng): () => void {
  let last: { at: number; pos: LatLng } | null = null;
  let sending = false;
  let done = false;

  const tick = async () => {
    const m = mine.get(shareId);
    if (done || !m) return;
    const now = Date.now();
    if (now >= expiresAt) { endLocal(shareId); changed(); return; }
    const pos = m.current;
    if (sending || !shouldSendUpdate(last, pos, now)) return;
    sending = true;
    // An encrypted chat never falls back to plain coordinates.
    const body = key ? { ciphertext: sealPosition(pos, shareId, key) } : { lat: pos.lat, lng: pos.lng };
    const r = await v2Request('PUT', `${liveBase(chatId)}/${enc(shareId)}`, body);
    sending = false;
    if (r.ok) last = { at: now, pos };
    else if (r.status === 410 || r.status === 403 || r.status === 404) { stopped.add(shareId); endLocal(shareId); changed(); }
  };
  const moved = (p: Parameters<typeof toLatLng>[0]) => {
    const m = mine.get(shareId);
    if (!m) return;
    m.current = toLatLng(p);
    changed();
    void tick();
  };

  const watchId = Geolocation.watchPosition(moved, () => {}, { enableHighAccuracy: isPrecise(), distanceFilter: 10, maximumAge: 10_000 });
  // The heartbeat only runs in the foreground: in the background the last fix may be old.
  const timer = setInterval(() => { if (AppState.currentState === 'active') void tick(); }, 15_000);
  const end = setTimeout(() => void tick(), Math.max(0, expiresAt - Date.now()) + 50);
  const appState: NativeEventSubscription = AppState.addEventListener('change', s => {
    if (s === 'active') Geolocation.getCurrentPosition(moved, () => {}, { enableHighAccuracy: isPrecise(), timeout: 20_000, maximumAge: 5_000 });
  });
  mine.set(shareId, {
    chatId, messageId: '', expiresAt, current: first,
    stopWatching: () => {
      done = true;
      Geolocation.clearWatch(watchId);
      clearInterval(timer);
      clearTimeout(end);
      appState.remove();
    },
  });
  void tick();
  return () => endLocal(shareId);
}

export type StartLiveResult = 'ok' | 'already' | 'duration' | 'unavailable' | 'insecure' | 'error';

/** `seal` encrypts exactly like a text message; null = refused. */
export async function startLive(args: {
  chatId: string;
  plan: LivePlan['id'];
  coords: LatLng;
  seal: (plain: string, ownId?: string) => Promise<string | null>;
  replyToId?: string;
}): Promise<StartLiveResult> {
  const { chatId, plan, coords, seal, replyToId } = args;
  listenSocket();
  const clientId = `live_${Date.now()}`;
  let key: string | null = newShareKey();
  let text = locationText(coords, true, key);
  let content = await seal(text, clientId);
  if (content == null) return 'insecure';
  if (content === text) {
    // This chat is not encrypted: a key sitting next to the positions on the server would protect nothing.
    key = null;
    text = locationText(coords, true);
    content = text;
  }
  const r = await startLiveShare(chatId, plan, { content, clientMessageId: clientId, ...(replyToId ? { replyToId } : {}) });
  if (!r.ok) return r.reason === 'limit' ? 'already' : r.reason === 'duration' ? 'duration' : r.reason === 'unavailable' || r.reason === 'forbidden' ? 'unavailable' : 'error';
  const expiresAt = r.expiresAt ?? Date.now();
  if (r.messageId) {
    // Our own single-use ciphertext cannot be decrypted again: keep the text for this device.
    if (content !== text) cachePlaintext(r.messageId, text);
    const c = chats.get(chatId) ?? { fetchedAt: 0, byMessage: new Map<string, string>(), ends: new Map<string, number>() };
    c.byMessage.set(r.messageId, r.shareId);
    c.ends.set(r.messageId, expiresAt);
    chats.set(chatId, c);
  }
  watch(chatId, r.shareId, key, expiresAt, coords);
  const m = mine.get(r.shareId);
  if (m) m.messageId = r.messageId ?? '';
  changed();
  return 'ok';
}

/** Stops sending at once; returns false if the server could not be told (the person can tap Stop again). */
export async function stopLive(chatId: string, shareId: string): Promise<boolean> {
  endLocal(shareId);
  changed();
  const ok = await stopLiveShare(chatId, shareId);
  if (ok) { stopped.add(shareId); changed(); }
  return ok;
}

/** Logout: call while the auth token is still there. */
export function stopAllLiveShares() {
  [...mine.entries()].forEach(([shareId, m]) => { void stopLive(m.chatId, shareId); });
  unsubscribeSocket?.();
  unsubscribeSocket = null;
  chats.clear();
  updates.clear();
  stopped.clear();
}

export type LiveView = {
  ended: boolean;
  /** Older chats only: whether it still runs is not known until the server's list arrives. */
  unknown: boolean;
  expiresAt: number | null;
  shareId: string | null;
  /** This phone is the one sending. */
  sending: boolean;
  /** Newest position of my own share, or the raw last update of someone else's (open it with geo.openPosition). */
  own: LatLng | null;
  update: Update | null;
};

/** State of one live message. */
export function useLiveShare(chatId: string, messageId: string, meta: Record<string, unknown> | undefined): LiveView {
  useSyncExternalStore(
    f => { listenSocket(); subscribers.add(f); return () => { subscribers.delete(f); }; },
    () => version,
  );
  const list = chats.get(chatId) ?? null;
  const fromMessage = parseTime(meta?.expiresAt);
  const expiresAt = fromMessage ?? list?.ends.get(messageId) ?? null;
  const unknown = fromMessage == null && isOldChatRef(chatId) && expiresAt == null && !(list && list.fetchedAt > 0);
  const startedAt = expiresAt != null && typeof meta?.durationSeconds === 'number' ? expiresAt - meta.durationSeconds * 1000 : null;
  const shareId = list?.byMessage.get(messageId) ?? null;
  const ended = !unknown && liveEnded({
    now: Date.now(), expiresAt, startedAt, stopped: shareId != null && stopped.has(shareId),
    list: list && list.fetchedAt > 0 ? { fetchedAt: list.fetchedAt, has: shareId != null } : null,
  });
  useEffect(() => {
    if (ended) return;
    void loadShares(chatId);
    const t = setInterval(() => { void loadShares(chatId); changed(); }, 30_000);
    return () => clearInterval(t);
  }, [chatId, ended]);
  const m = shareId ? mine.get(shareId) : undefined;
  return { ended, unknown, expiresAt, shareId, sending: !!m, own: m?.current ?? null, update: (shareId && updates.get(shareId)) || null };
}

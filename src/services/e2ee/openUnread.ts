/**
 * Opens and saves messages that came in while the app was closed, without anyone opening the chat. The backup can only hold
 * what a phone has read: without this, a long unread chat would stay closed on a new phone for ever.
 *
 * Oldest first, the order message keys expect, so thousands of unread messages open too. Nothing is marked as read.
 */
import { DeviceEventEmitter } from 'react-native';

import { fetchHopenityChatMessages } from '../chatService';
import { chatKeys, decodeHistoryRow } from '../search/history';
import { HISTORY_RESTORED_EVENT } from './archive';
import { isV2Envelope } from './secureMessaging';
import { isSenderKeyEnvelope } from './senderKey';
import { readPlaintext } from './sessionStore';

const PAGE = 100;
const MAX_PAGES = 30;
const CHATS_PER_RUN = 15;

export type UnreadChat = { id: string; isGroup?: boolean; isV1Chat?: boolean; unreadCount: number; peerUserId?: string | null; sortAt?: number };

/** Chats already done, with what they looked like then. In memory: a restart looks once more. */
const done = new Map<string, string>();
let running = false;

export async function openUnread(token: string, me: string, chats: UnreadChat[]): Promise<void> {
  if (running || !token || !me || me === 'me') return;
  const keyOf = (c: UnreadChat) => `${me}:${c.isGroup || !c.isV1Chat ? 'v2' : 'v1'}:${c.id}`;
  const seen = (c: UnreadChat) => `${c.sortAt ?? 0}:${c.unreadCount}`;
  // One unread message is the one the chat list has just opened itself.
  const todo = chats.filter(c => c.unreadCount > 1 && done.get(keyOf(c)) !== seen(c)).slice(0, CHATS_PER_RUN);
  if (todo.length === 0) return;
  running = true;
  let opened = 0;
  try {
    for (const c of todo) {
      const n = await openChat(token, me, c);
      if (n == null) continue; // no connection: again next time
      opened += n;
      done.set(keyOf(c), seen(c));
      await new Promise<void>(r => setTimeout(() => r(), 150));
    }
  } finally {
    running = false;
  }
  if (opened > 0) DeviceEventEmitter.emit(HISTORY_RESTORED_EVENT);
}

type Row = Record<string, unknown>;
const locked = (r: Row, chat: string) => {
  const wire = String(r.content ?? '').trimStart();
  return (isV2Envelope(wire) || isSenderKeyEnvelope(wire)) && readPlaintext(String(r.id), chat) == null;
};

async function openChat(token: string, me: string, c: UnreadChat): Promise<number | null> {
  const useV2 = !!c.isGroup || !c.isV1Chat;
  const ctx = { chatId: c.id, token, isGroup: !!c.isGroup, useV2, me, peerUserId: c.peerUserId ?? null };
  const rows: Row[] = [];
  let before: number | string | undefined;
  try {
    for (let page = 0; page < MAX_PAGES && rows.length < c.unreadCount; page++) {
      const res = await fetchHopenityChatMessages(c.id, token, { limit: PAGE, before, isGroup: useV2, throwOnError: true });
      const got = res.messages as unknown as Row[];
      rows.push(...got);
      const oldest = Math.min(...got.map(r => Number(r.id)));
      const next = res.pagination?.nextBefore ?? (Number.isFinite(oldest) ? oldest : null);
      if (got.length === 0 || next == null || res.pagination?.hasMore === false || String(next) === String(before)) break;
      before = next;
    }
  } catch {
    return null;
  }
  const keys = chatKeys(ctx);
  let opened = 0;
  const waiting = rows.filter(r => locked(r, c.id)).sort((a, b) => Number(a.id) - Number(b.id));
  for (const [i, row] of waiting.entries()) {
    try {
      decodeHistoryRow(row, ctx, keys);
      if (!locked(row, c.id)) opened += 1;
    } catch {
      /* one bad row must not stop the rest */
    }
    if (i % 10 === 9) await new Promise<void>(r => setTimeout(() => r(), 0)); // keep the screen responsive
  }
  return opened;
}

/**
 * iOS: carry out the notification actions HopeChatReplyRelay.swift queued.
 *
 * The relay writes one JSON file per Reply / Mark as read into the App Group
 * (`hopechat-reply-queue/<id>.json`) and bumps an NSUserDefaults key. We drain
 * when that key changes (app running, foreground or background), when the app
 * becomes active, and at startup — so a reply typed while the app was killed
 * goes out the next time HopeChat opens.
 *
 * Exactly once:
 *  - A file is CLAIMED by renaming it to `.sending`; only one drain wins the
 *    rename, so two drains can never send the same reply.
 *  - The reply's client id is derived from the file id, so if the app dies
 *    mid-send and the claim is retried later, the server stores it once.
 *  - A reply is only treated as sent when the server confirmed it; until then
 *    the relay's "will send when you open HopeChat" notice stays.
 */
import { AppState, Platform, Settings } from 'react-native';
import RNFS from 'react-native-fs';
import notifee from '@notifee/react-native';

import { NSE_APP_GROUP } from './notificationShared';
import {
  MARK_READ_ACTION_ID,
  MUTE_ACTION_ID,
  REPLY_ACTION_ID,
  markNotificationChatRead,
  muteNotificationChat,
  replyFailureText,
  sendNotificationReply,
} from './notificationReply';

export const REPLY_QUEUE_FOLDER = 'hopechat-reply-queue';
export const REPLY_QUEUE_TICK_KEY = 'hc_reply_queue_tick';
/** A claim older than this was abandoned (app killed mid-send): retry it. */
const STALE_CLAIM_MS = 2 * 60_000;

type QueuedAction = {
  v: number;
  id: string;
  action: string;
  text: string;
  data: Record<string, string>;
  at: number;
};

function chatIdOf(data: Record<string, string>): string {
  return String(data.chatId ?? data.chat_id ?? data.conversationId ?? '');
}

async function withdrawPendingNotice(chatId: string): Promise<void> {
  if (!chatId) return;
  try {
    await notifee.cancelNotification(`hc_reply_pending_${chatId}`);
  } catch {
    /* best-effort */
  }
}

/** Process one claimed file. Returns 'done' (delete) or 'retry' (put back). */
export async function processQueuedAction(item: QueuedAction): Promise<'done' | 'retry'> {
  const data = item.data ?? {};
  const chatId = chatIdOf(data);
  // Lazy: messageNotification imports notificationReply.
  const { clearChatNotification, showReplyFailure } =
    require('./messageNotification') as typeof import('./messageNotification');

  if (item.action === MARK_READ_ACTION_ID) {
    await markNotificationChatRead(data).catch(() => false);
    await clearChatNotification(chatId);
    return 'done';
  }
  if (item.action === MUTE_ACTION_ID) {
    // Not retried: a later retry could re-mute a chat the user has unmuted.
    await muteNotificationChat(data).catch(() => false);
    await clearChatNotification(chatId);
    return 'done';
  }
  if (item.action !== REPLY_ACTION_ID) return 'done';

  const outcome = await sendNotificationReply(data, item.text, { clientId: `nr_${item.id}` });
  if (outcome.ok) {
    await withdrawPendingNotice(chatId);
    await clearChatNotification(chatId);
    return 'done';
  }
  if (outcome.reason === 'empty') {
    await withdrawPendingNotice(chatId);
    return 'done';
  }
  await withdrawPendingNotice(chatId);
  if (outcome.reason === 'network') {
    await showReplyFailure(data, 'Not sent yet. HopeChat will try again when you are back online.');
    return 'retry';
  }
  await showReplyFailure(data, replyFailureText(outcome));
  return 'done';
}

let draining: Promise<void> | null = null;

/** Send everything queued. Concurrent calls share one run. */
export function drainIosReplyQueue(): Promise<void> {
  if (Platform.OS !== 'ios') return Promise.resolve();
  if (draining) return draining;
  draining = (async () => {
    try {
      const root = await RNFS.pathForGroup(NSE_APP_GROUP);
      if (!root) return;
      const dir = `${root}/${REPLY_QUEUE_FOLDER}`;
      if (!(await RNFS.exists(dir))) return;
      const entries = await RNFS.readDir(dir);
      const now = Date.now();
      const todo = entries
        .filter(e => e.isFile())
        .filter(
          e =>
            e.name.endsWith('.json') ||
            (e.name.endsWith('.sending') && now - (e.mtime?.getTime() ?? now) > STALE_CLAIM_MS),
        )
        .sort((a, b) => (a.mtime?.getTime() ?? 0) - (b.mtime?.getTime() ?? 0));

      for (const entry of todo) {
        const base = entry.path.replace(/\.(json|sending)$/, '');
        const claimed = `${base}.sending`;
        try {
          if (entry.path !== claimed) await RNFS.moveFile(entry.path, claimed);
          else await RNFS.touch(claimed, new Date(), new Date()); // re-claim a stale one
        } catch {
          continue; // another drain took it
        }
        let item: QueuedAction | null = null;
        try {
          item = JSON.parse(await RNFS.readFile(claimed, 'utf8')) as QueuedAction;
        } catch {
          item = null;
        }
        if (!item?.id) {
          await RNFS.unlink(claimed).catch(() => undefined);
          continue;
        }
        const result = await processQueuedAction(item).catch(() => 'retry' as const);
        if (result === 'done') await RNFS.unlink(claimed).catch(() => undefined);
        else await RNFS.moveFile(claimed, `${base}.json`).catch(() => undefined);
      }
    } catch {
      /* next trigger retries */
    } finally {
      draining = null;
    }
  })();
  return draining;
}

let started = false;

/** Start watching for queued replies (iOS only; safe to call more than once). */
export function startIosReplyQueue(): void {
  if (Platform.OS !== 'ios' || started) return;
  started = true;
  try {
    Settings.watchKeys([REPLY_QUEUE_TICK_KEY], () => {
      void drainIosReplyQueue();
    });
  } catch {
    /* falls back to the app-active trigger */
  }
  AppState.addEventListener('change', s => {
    if (s === 'active') void drainIosReplyQueue();
  });
  // Startup: a reply typed while the app was killed.
  setTimeout(() => void drainIosReplyQueue(), 1500);
}

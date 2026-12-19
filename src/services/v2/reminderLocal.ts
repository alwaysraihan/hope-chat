/**
 * On-device reminder alarm. The server's reminder push covers chats it knows
 * (newer chats, every device of the user). Older DMs are refused there, so the
 * phone keeps its own alarm until the server confirms it will send one.
 * The message preview stays on this phone.
 */
const CHANNEL_ID = 'message-reminders';
const nid = (id: string) => `reminder-${id}`;

// Lazy: notifee is native and must not load in jest or at import time.
function notifeeMod(): any | null {
  try { return require('@notifee/react-native'); } catch { return null; }
}

// A cancel must wait for a schedule still in flight, or the alarm lands after it.
const pending = new Map<string, Promise<void>>();

export function scheduleLocalReminder(r: { id: string; chatId: string; chatName: string; preview: string; remindAt: number }): Promise<void> {
  const p = doSchedule(r).finally(() => { if (pending.get(r.id) === p) pending.delete(r.id); });
  pending.set(r.id, p);
  return p;
}

async function doSchedule(r: { id: string; chatId: string; chatName: string; preview: string; remindAt: number }): Promise<void> {
  const m = notifeeMod();
  if (!m || r.remindAt <= Date.now()) return;
  try {
    const notifee = m.default;
    await notifee.createChannel({ id: CHANNEL_ID, name: 'Message reminders', importance: m.AndroidImportance.HIGH });
    await notifee.createTriggerNotification(
      {
        id: nid(r.id),
        title: `Reminder · ${r.chatName}`,
        body: r.preview || 'You asked to be reminded about a message.',
        data: { type: 'REMINDER', chatId: r.chatId, conversationId: r.chatId },
        android: { channelId: CHANNEL_ID, smallIcon: 'ic_launcher', pressAction: { id: 'default' } },
      },
      { type: m.TriggerType.TIMESTAMP, timestamp: r.remindAt },
    );
  } catch { /* the server push, if any, still covers it */ }
}

export async function cancelLocalReminder(id: string): Promise<void> {
  await pending.get(id)?.catch(() => undefined);
  const m = notifeeMod();
  if (!m) return;
  try { await m.default.cancelTriggerNotification(nid(id)); } catch { /* */ }
}

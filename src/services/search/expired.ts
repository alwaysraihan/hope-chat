/** Disappearing messages: something that has vanished from the chat must not be searchable. */
import { effectiveTimer, isExpired, timerKey } from '../disappearing';
import { legacyDisappearingTimer } from '../chatPrefs';

/** A checker with the chat's timer read once (it is asked for every indexed message). */
export function expiryChecker(chats: { id: string; isGroup?: boolean; isV1Chat?: boolean }[]): (chatId: string, at: number) => boolean {
  const timers = new Map<string, ReturnType<typeof effectiveTimer>>();
  const now = Date.now();
  const keyOf = (id: string) => {
    const chat = chats.find(c => String(c.id) === id);
    return chat ? timerKey(id, !!chat.isGroup || !chat.isV1Chat) : id;
  };
  return (chatId, at) => {
    let timer = timers.get(chatId);
    if (timer === undefined) timers.set(chatId, (timer = effectiveTimer(keyOf(chatId), legacyDisappearingTimer(chatId))));
    return isExpired(at, timer, now);
  };
}

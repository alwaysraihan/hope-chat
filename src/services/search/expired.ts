/** Disappearing messages: something that has vanished from the chat must not be searchable. */
import { effectiveTimer, isExpired } from '../disappearing';
import { legacyDisappearingTimer } from '../chatPrefs';

/** A checker with the chat's timer read once (it is asked for every indexed message). */
export function expiryChecker(): (chatId: string, at: number) => boolean {
  const timers = new Map<string, ReturnType<typeof effectiveTimer>>();
  const now = Date.now();
  return (chatId, at) => {
    let timer = timers.get(chatId);
    if (timer === undefined) timers.set(chatId, (timer = effectiveTimer(chatId, legacyDisappearingTimer(chatId))));
    return isExpired(at, timer, now);
  };
}

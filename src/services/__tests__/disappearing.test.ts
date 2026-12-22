/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('react-native-mmkv', () => {
  const m = new Map<string, any>();
  return {
    createMMKV: () => ({
      set: (k: string, v: any) => void m.set(k, v),
      getString: (k: string) => m.get(k),
      clearAll: () => m.clear(),
    }),
  };
});

import {
  applyTimerMessage,
  buildTimerText,
  DISAPPEARED_PREVIEW,
  disappearingPreview,
  effectiveTimer,
  isExpired,
  nextExpiryInMs,
  parseTimerText,
  readChatTimer,
  readableTimerText,
  timerSystemLine,
} from '../disappearing';

const DAY = 86_400;

describe('timer message format', () => {
  it('round-trips and reads well for old apps', () => {
    const t = buildTimerText(DAY);
    expect(parseTimerText(t)).toBe(DAY);
    expect(t).toContain('⏱ Disappearing messages: 24 hours');
    expect(parseTimerText(buildTimerText(0))).toBe(0);
    expect(readableTimerText(t)).toBe('⏱ Disappearing messages: 24 hours');
  });
  it('typed text never counts as a timer message', () => {
    expect(parseTimerText('⏱ Disappearing messages: 24 hours [86400]')).toBeNull();
    expect(parseTimerText('hello')).toBeNull();
    expect(parseTimerText(undefined)).toBeNull();
  });
  it('system lines, English and Bangla', () => {
    expect(timerSystemLine(DAY, true, 'X')).toBe('You set disappearing messages to 24 hours');
    expect(timerSystemLine(0, false, 'Saudi')).toBe('Saudi turned off disappearing messages');
    expect(timerSystemLine(7 * DAY, false, 'S', 'bn')).toContain('৭ দিন');
  });
});

describe('sync between phones', () => {
  it('only a newer timer message replaces the setting', () => {
    expect(applyTimerMessage('c1', DAY, 1000)).toBe(true);
    expect(applyTimerMessage('c1', 7 * DAY, 500)).toBe(false); // older history
    expect(readChatTimer('c1')).toEqual({ seconds: DAY, since: 1000 });
    expect(applyTimerMessage('c1', 0, 2000)).toBe(true); // turned off later
    expect(effectiveTimer('c1', { seconds: DAY, since: 0 })?.seconds).toBe(0); // synced off wins over local
  });
  it('a message keeps the timer it was sent under when the timer changes', () => {
    applyTimerMessage('c3', 60, 10_000);
    applyTimerMessage('c3', 0, 200_000); // turned off
    applyTimerMessage('c3', 3600, 300_000);
    const t = effectiveTimer('c3', null);
    expect(isExpired(20_000, t, 1e12)).toBe(true); // does not come back
    expect(isExpired(250_000, t, 1e12)).toBe(false); // sent while off
    expect(isExpired(5_000, t, 1e12)).toBe(false); // before any timer
    expect(nextExpiryInMs([310_000], t, 310_000)).toBe(3_600_000);
  });
  it('a chat whose timer was only ever off has none', () => {
    applyTimerMessage('c4', 0, 10_000);
    expect(effectiveTimer('c4', { seconds: DAY, since: 0 })).toBeNull();
  });
  it('falls back to the phone setting when the chat has no timer message', () => {
    expect(effectiveTimer('c-none', { seconds: DAY, since: 5 })).toEqual({ seconds: DAY, since: 5 });
    expect(effectiveTimer('c-none', null)).toBeNull();
  });
});

describe('expiry', () => {
  const timer = { seconds: 60, since: 10_000 };
  it('messages sent before the timer stay', () => {
    expect(isExpired(5_000, timer, 1e12)).toBe(false);
  });
  it('messages after it go once their time is up', () => {
    expect(isExpired(20_000, timer, 79_000)).toBe(false);
    expect(isExpired(20_000, timer, 81_000)).toBe(true);
    expect(isExpired(20_000, null, 1e12)).toBe(false);
  });
  it('one wake-up for the soonest expiry', () => {
    expect(nextExpiryInMs([20_000, 30_000, 5_000], timer, 25_000)).toBe(55_000);
    expect(nextExpiryInMs([20_000], timer, 90_000)).toBeNull();
  });
});

describe('chat list preview', () => {
  it('shows a timer message as its line and applies it', () => {
    expect(disappearingPreview('c2', buildTimerText(DAY), 1000, null, 2000)).toBe('⏱ Disappearing messages: 24 hours');
    expect(readChatTimer('c2')?.seconds).toBe(DAY);
  });
  it('hides a last message whose time is up', () => {
    expect(disappearingPreview('c2', 'secret', 2000, null, 2000 + DAY * 1000 + 1)).toBe(DISAPPEARED_PREVIEW);
    expect(disappearingPreview('c2', 'fresh', 2000, null, 3000)).toBe('fresh');
  });
});

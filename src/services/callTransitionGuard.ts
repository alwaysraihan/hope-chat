/**
 * Suppresses old call screen's safePop when we intentionally swap screens
 * (mode switch audio↔video, or accepting a new incoming call over an existing one).
 *
 * Set this flag true before navigation.replace / CommonActions.reset, then reset
 * it after a short delay to allow the old screen's onDisconnected to fire harmlessly.
 */

let _transitioning = false;
let _timer: ReturnType<typeof setTimeout> | null = null;

export function beginCallTransition(durationMs = 600): void {
  _transitioning = true;
  if (_timer !== null) clearTimeout(_timer);
  _timer = setTimeout(() => {
    _transitioning = false;
    _timer = null;
  }, durationMs);
}

export function isCallTransitioning(): boolean {
  return _transitioning;
}

/* ───────── One call, one chat card across a voice/video switch ───────── */

type Carried = { conversationId: string; connectedAtMs: number; at: number };
let _modeSwitchUntil = 0;
let _carried: Carried | null = null;

/** Call just before replacing AudioCall with VideoCall (or back) mid-call: the old screen must not log the call. */
export function beginModeSwitch(durationMs = 2000): void {
  _modeSwitchUntil = Date.now() + durationMs;
}
export function isModeSwitching(now = Date.now()): boolean {
  return now < _modeSwitchUntil;
}
/** The old screen hands over when the talk started, so the new screen logs one call with the whole duration. */
export function carryCallAcrossSwitch(conversationId: string, connectedAtMs: number): void {
  _carried = { conversationId, connectedAtMs, at: Date.now() };
}
/** The new screen picks it up (once, and only for the same conversation within 10 seconds). */
export function takeCarriedCall(conversationId: string, now = Date.now()): number | null {
  const c = _carried;
  _carried = null;
  return c && c.conversationId === conversationId && now - c.at < 10_000 ? c.connectedAtMs : null;
}

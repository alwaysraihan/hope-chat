/** How long a send waits for the one before it. A stuck request must not hold up the rest. */
export const SEND_TURN_TIMEOUT_MS = 15_000;

/** Resolves once `before` settles, or after the timeout, whichever comes first. Never rejects. */
export function waitForTurn(before: Promise<unknown>, timeoutMs = SEND_TURN_TIMEOUT_MS): Promise<void> {
  return new Promise<void>(resolve => {
    const t = setTimeout(resolve, timeoutMs);
    before.then(
      () => { clearTimeout(t); resolve(); },
      () => { clearTimeout(t); resolve(); },
    );
  });
}

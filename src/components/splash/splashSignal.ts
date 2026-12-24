/** Lets the navigator tell the splash overlay that the first screen exists (after Hopenity's splashSignal). */
type Listener = (skip: boolean) => void;

let ready: { skip: boolean } | null = null;
let listener: Listener | null = null;

export function markSplashReady(skip: boolean): void {
  if (ready) return;
  ready = { skip };
  listener?.(skip);
}

export function onSplashReady(cb: Listener): () => void {
  listener = cb;
  if (ready) cb(ready.skip);
  return () => { if (listener === cb) listener = null; };
}

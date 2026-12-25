/** The message list and the composer are far apart in the tree; this lets a tap on the messages close the open tray. */
let close: (() => void) | null = null;

/** The composer sets this while its emoji or quick reply tray is open. Returns the clean-up. */
export function onTapOutsideTray(fn: () => void): () => void {
  close = fn;
  return () => { if (close === fn) close = null; };
}

export const tapOutsideTray = (): void => close?.();

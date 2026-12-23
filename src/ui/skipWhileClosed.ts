/**
 * For `React.memo` on sheets and pickers: a closed one shows nothing, so it is not redrawn with its
 * screen. Opening it always redraws with the newest props.
 */
export const skipWhileClosed = (a: { visible: boolean }, b: { visible: boolean }): boolean => !a.visible && !b.visible;

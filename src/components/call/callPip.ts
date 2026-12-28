/** iPhone: the picture keeps playing in a small window when the app is left, and closes when it is back. */
const SIZE = { width: 9, height: 16 };
export const CALL_PIP = { enabled: true, startAutomatically: true, stopAutomatically: true, preferredSize: SIZE };
/** While the call screen lies under another screen, the in-app window has it instead. */
export const NO_PIP = { ...CALL_PIP, enabled: false, startAutomatically: false };

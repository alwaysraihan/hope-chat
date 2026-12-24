import { useEffect } from 'react';
import { AppState, Platform, StatusBar } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { SystemBars } from 'react-native-edge-to-edge';

/** Colour of the clock, battery and navigation icons: 'dark' on light screens, 'light' on dark ones. */
export type BarIcons = 'light' | 'dark';

// The one place that sets it. Don't render React Native's <StatusBar>: when it unmounts, Android gets
// "default", which means white icons, also on a white screen.
let base: BarIcons = 'dark';
const stack: { icons: BarIcons }[] = [];
let queued: ReturnType<typeof setImmediate> | null = null;

export const currentBarIcons = (): BarIcons => stack[stack.length - 1]?.icons ?? base;

function apply() {
  if (queued) clearImmediate(queued);
  queued = setImmediate(() => {
    queued = null;
    const icons = currentBarIcons();
    // Reaches open modals too, which are separate windows on Android (needs the keyboard-controller patch).
    StatusBar.setBarStyle(icons === 'light' ? 'light-content' : 'dark-content', true);
    if (Platform.OS === 'android') SystemBars.setStyle({ navigationBar: icons });
  });
}

/** The app theme's icons, used by every screen that doesn't ask for its own. */
export function AppBars({ icons }: { icons: BarIcons }) {
  useEffect(() => { base = icons; apply(); }, [icons]);
  // Android drops a change made before its window exists (started by a notification), so set it again on return.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active') apply(); });
    return () => sub.remove();
  }, []);
  return null;
}

/** Icons for one screen or full-screen modal, while its screen is in front. */
export function ScreenBars({ icons }: { icons: BarIcons }) {
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return undefined;
    const entry = { icons };
    stack.push(entry);
    apply();
    return () => { stack.splice(stack.indexOf(entry), 1); apply(); };
  }, [focused, icons]);
  return null;
}

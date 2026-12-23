import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/**
 * Runs an action once a Modal has really gone. iOS cannot open a sheet over one that is still
 * closing: the second is lost and the first stays on screen, dead. A fixed delay loses that race on a slow phone.
 * Pass `onDismiss` to the Modal (iOS calls it when the animation ends). Android has no such event, so it waits briefly.
 */
export function useAfterClose() {
  const next = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onDismiss = useCallback(() => {
    clearTimeout(timer.current);
    const run = next.current;
    next.current = null;
    run?.();
  }, []);
  const afterClose = useCallback((run: () => void) => {
    clearTimeout(timer.current);
    next.current = run;
    // On iOS this is only a safety net, for a Modal that never reports closing.
    timer.current = setTimeout(onDismiss, Platform.OS === 'ios' ? 1500 : 250);
  }, [onDismiss]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { afterClose, onDismiss };
}

import React, { useEffect, useRef } from 'react';
import { Platform, type TextInput } from 'react-native';

/** Longer than a stack transition: used when the navigator never reports its end. */
export const FOCUS_FALLBACK_MS = 500;

/**
 * Focuses an input once the screen has finished sliding in, so the keyboard is up on arrival.
 * `autoFocus` often loses the keyboard on Android while the transition is still running.
 * Only on first entry: coming back from a result does not pop the keyboard again.
 */
export function useFocusAfterTransition(navigation: { addListener: (e: any, cb: (ev?: any) => void) => () => void }) {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    let done = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const focus = () => {
      const input = ref.current;
      if (done || !input) return;
      done = true;
      // Android ignores focus() on a field it thinks is focused already, keyboard or not.
      if (Platform.OS === 'android' && input.isFocused?.()) input.blur();
      retry = setTimeout(() => ref.current?.focus(), Platform.OS === 'android' ? 50 : 0);
    };
    const off = navigation.addListener('transitionEnd', e => { if (!e?.data?.closing) focus(); });
    const fallback = setTimeout(focus, FOCUS_FALLBACK_MS);
    return () => {
      off();
      clearTimeout(fallback);
      if (retry) clearTimeout(retry);
    };
  }, [navigation]);
  return ref;
}

import { useEffect, useRef } from 'react';
import RNShake from 'react-native-shake';
import { useIsFocused } from '@react-navigation/native';
import {
  HIDDEN_BIO_KEY, authenticateBiometric, getHiddenSettings, hasSecretCode, shakeAvailable, usePrivacyVersion,
} from '../../services/v2/chatLock';

/** Shake force as a multiple of gravity (react-native-shake: 0.75 light, 1.33 normal, 1.8 heavy). */
export const SHAKE_FORCE = { gentle: 0.75, medium: 1.33, firm: 1.8 } as const;

/** Calls onShake on each shake while `enabled`. Debounced, so one shake is one call. */
export function useShake(onShake: () => void, enabled: boolean, sensitivity: keyof typeof SHAKE_FORCE = 'medium') {
  const cb = useRef(onShake);
  cb.current = onShake;
  useEffect(() => {
    if (!enabled || !shakeAvailable()) return;
    RNShake.configure(SHAKE_FORCE[sensitivity]);
    let last = 0;
    const sub = RNShake.addListener(() => {
      const now = Date.now();
      if (now - last < 1500) return;
      last = now;
      cb.current();
    });
    return () => sub.remove();
  }, [enabled, sensitivity]);
}

/**
 * Shake on Chats opens HiddenChats when "Shake to reveal" is on in Hidden chats settings and a secret code exists.
 * If Face ID is on for hidden chats, it must pass first (a cancelled or failed check does nothing).
 * Mount in HomeScreen: useShakeToReveal(navigation). It only listens while that screen is focused.
 */
export function useShakeToReveal(navigation: { navigate: (...a: any[]) => void }) {
  usePrivacyVersion();
  const focused = useIsFocused();
  const s = getHiddenSettings();
  const busy = useRef(false);
  useShake(
    () => {
      if (busy.current || !hasSecretCode()) return;
      busy.current = true;
      const go = async () => {
        try {
          const cur = getHiddenSettings();
          if (cur.faceId) {
            const r = await authenticateBiometric(HIDDEN_BIO_KEY, 'Show hidden chats');
            if (!r.ok) return;
          }
          navigation.navigate('HiddenChats');
        } finally {
          busy.current = false;
        }
      };
      void go();
    },
    focused && s.shake,
    s.sensitivity,
  );
}

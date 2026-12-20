/**
 * Cross-platform in-app toast notification.
 *
 * Usage (imperative, call from anywhere):
 *   Toast.show('Saved to gallery!', 'success')
 *   Toast.show('Download failed', 'error')
 *   Toast.show('Downloading…', 'loading')
 *
 * Render <ToastContainer /> once at the app root (inside NavigationContainer).
 */

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { Check, X, Info, Loader } from 'lucide-react-native';
import { useAppTheme, useColors } from '../context/ThemeContext';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ToastType = 'success' | 'error' | 'info' | 'loading';

interface ToastEntry {
  message: string;
  type: ToastType;
  id: number;
}

// ─── Singleton ref ────────────────────────────────────────────────────────────

type ShowFn = (message: string, type?: ToastType, durationMs?: number) => void;
let _show: ShowFn | null = null;

export const Toast = {
  show: (message: string, type: ToastType = 'info', durationMs?: number) => {
    _show?.(message, type, durationMs);
  },
  success: (message: string) => _show?.(message, 'success'),
  error: (message: string) => _show?.(message, 'error'),
  info: (message: string) => _show?.(message, 'info'),
  loading: (message: string) => _show?.(message, 'loading', 30_000),
};

// ─── Icon helper ─────────────────────────────────────────────────────────────

function ToastIcon({ type }: { type: ToastType }) {
  const c = useColors();
  const tint = type === 'success' ? c.success : type === 'error' ? c.error : type === 'loading' ? c.primary : c.textSecondary;
  const Icon = type === 'success' ? Check : type === 'error' ? X : type === 'loading' ? Loader : Info;
  return (
    <View style={[styles.icon, { backgroundColor: tint + '22' }]}>
      <Icon size={16} color={tint} strokeWidth={2.6} />
    </View>
  );
}

// ─── Container (render at app root) ──────────────────────────────────────────

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const idRef = useRef(0);
  const insets = useSafeAreaInsets();

  const show: ShowFn = useCallback((message, type = 'info', durationMs = 2800) => {
    const id = ++idRef.current;
    setToasts(prev => {
      // When showing a result (success / error / info), remove any lingering
      // "loading" toasts so they don't pile up on top of the result.
      const base = type === 'loading'
        ? prev.slice(-2)                          // loading: keep recent, add this
        : prev.slice(-2).filter(t => t.type !== 'loading'); // result: evict loading first
      return [...base, { message, type, id }];
    });
    // Loading toasts are manually evicted by the next success/error call above.
    // All other types auto-dismiss after durationMs.
    if (type !== 'loading') {
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, durationMs);
    }
  }, []);

  useEffect(() => {
    _show = show;
    return () => { _show = null; };
  }, [show]);

  const stack = (
    <View style={[styles.stack, { top: insets.top + 4 }]} pointerEvents="none">
      {toasts.map(t => (
        <ToastItem key={t.id} entry={t} />
      ))}
    </View>
  );
  // Above open sheets on iOS, or the message would be hidden behind them.
  if (Platform.OS !== 'ios') return stack;
  return toasts.length ? <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>{stack}</FullWindowOverlay> : null;
}

// ─── Individual toast item ────────────────────────────────────────────────────

function ToastItem({ entry }: { entry: ToastEntry }) {
  const { colors: c, isDark } = useAppTheme();
  const translateY = useRef(new Animated.Value(-24)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        tension: 80,
        friction: 9,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View
      style={[
        styles.toast,
        { backgroundColor: isDark ? c.surface2 : c.cardBg, borderColor: c.hairline },
        { opacity, transform: [{ translateY }] },
      ]}
    >
      <ToastIcon type={entry.type} />
      <Text style={[styles.message, { color: c.textPrimary }]} numberOfLines={3}>{entry.message}</Text>
    </Animated.View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

// Top pill, as in the 2.0 design: it never covers the composer or a sheet's buttons.
const styles = StyleSheet.create({
  stack: { position: 'absolute', left: 16, right: 16, gap: 8, zIndex: 9999, alignItems: 'center' },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: '100%',
    minHeight: 46,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 8,
    paddingRight: 18,
    paddingVertical: 7,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 8,
  },
  message: { flexShrink: 1, fontSize: 14, fontWeight: '500', lineHeight: 19 },
});

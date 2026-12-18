import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../../context/ThemeContext';
import { useBookingTones } from './palette';

/** Fixed action area at the bottom of a booking screen (prototype bottom:40px stack). */
export function BottomBar({ children, bg }: { children: React.ReactNode; bg?: string }) {
  const insets = useSafeAreaInsets();
  return <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 12, gap: 10, backgroundColor: bg }}>{children}</View>;
}

/** Quiet text link with a 44pt target. */
export function QuietLink({ title, onPress, subtle, hint }: { title: string; onPress: () => void; subtle?: boolean; hint?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityHint={hint} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: subtle ? c.textSecondary : c.primaryStrong }}>{title}</Text>
    </Pressable>
  );
}

/** Red outline button: the secondary, quieter way to cancel. */
export function OutlineDangerButton({ title, onPress, loading, disabled }: { title: string; onPress: () => void; loading?: boolean; disabled?: boolean }) {
  const t = useBookingTones();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={{ height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: t.dangerFg, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : 1 }}
    >
      {loading ? <ActivityIndicator color={t.dangerFg} /> : <Text style={{ color: t.dangerFg, fontSize: 16, fontWeight: '600' }}>{title}</Text>}
    </Pressable>
  );
}

/** Green "Join call" button (white on #137A52 is AA). */
export function JoinButton({ title, onPress, loading, disabled }: { title: string; onPress: () => void; loading?: boolean; disabled?: boolean }) {
  const t = useBookingTones();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={{ height: 54, borderRadius: 27, backgroundColor: t.joinGreen, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}
    >
      {loading ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>{title}</Text>}
    </Pressable>
  );
}

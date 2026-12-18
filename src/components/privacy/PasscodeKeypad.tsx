import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Delete, ScanFace } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';

/** Dots that fill as digits are typed. Error = red dots plus a one-time shake (still when Reduce Motion is on). */
export function PasscodeDots({ slots, filled, error, shakeKey }: { slots: number; filled: number; error?: boolean; shakeKey?: number }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (error && !reduce && shakeKey) {
      x.value = withSequence(withTiming(-10, { duration: 50 }), withTiming(10, { duration: 80 }), withTiming(-6, { duration: 70 }), withTiming(0, { duration: 50 }));
    }
  }, [error, reduce, shakeKey, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View
      style={[{ flexDirection: 'row', justifyContent: 'center', gap: 16, height: 24, alignItems: 'center' }, style]}
      accessible
      accessibilityLabel={`${filled} of ${slots} digits entered${error ? ', wrong passcode' : ''}`}
    >
      {Array.from({ length: slots }).map((_, i) => {
        const on = i < filled;
        const tone = error ? c.error : c.textPrimary;
        return (
          <View key={i} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: on || error ? tone : c.textSecondary, backgroundColor: on ? tone : 'transparent' }} />
        );
      })}
    </Animated.View>
  );
}

/** 3x4 keypad, 58pt keys. Bottom-left is the biometric key (inert and labelled when unavailable). */
export function PasscodeKeypad({
  onDigit,
  onDelete,
  disabled,
  onBio,
  bioLabel = "Face ID isn't available in this build yet",
}: {
  onDigit: (d: string) => void;
  onDelete: () => void;
  disabled?: boolean;
  onBio?: () => void;
  bioLabel?: string;
}) {
  const c = useColors();
  const key = (label: string, node: React.ReactNode, onPress?: () => void, a11y?: string, off?: boolean) => (
    <Pressable
      key={label}
      onPress={onPress}
      disabled={disabled || off || !onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled: !!(disabled || off || !onPress) }}
      style={({ pressed }) => ({
        width: 72,
        height: 58,
        borderRadius: 29,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: node && label.length === 1 ? (pressed ? c.surface2 : c.surface) : 'transparent',
        opacity: disabled || off ? 0.4 : 1,
      })}
    >
      {node}
    </Pressable>
  );
  const digit = (d: string) => key(d, <Text style={{ fontSize: 26, fontWeight: '600', color: c.textPrimary }}>{d}</Text>, () => onDigit(d));
  return (
    <View style={{ alignItems: 'center', gap: 12, opacity: disabled ? 0.6 : 1 }}>
      {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']].map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 22 }}>{row.map(digit)}</View>
      ))}
      <View style={{ flexDirection: 'row', gap: 22 }}>
        {key('bio', <ScanFace size={26} color={onBio ? c.textPrimary : c.textTertiary} />, onBio, onBio ? 'Use Face ID or fingerprint' : bioLabel, !onBio)}
        {digit('0')}
        {key('del', <Delete size={26} color={c.textPrimary} />, onDelete, 'Delete last digit')}
      </View>
    </View>
  );
}

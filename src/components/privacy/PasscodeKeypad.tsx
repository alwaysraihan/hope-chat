import React, { useEffect } from 'react';
import { Platform, Pressable, Text, Vibration, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Delete, ScanFace } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';

/** A light tap for a wrong passcode. Android only: iOS can't make Vibration short. */
export function buzzWrong(): void {
  if (Platform.OS === 'android') Vibration.vibrate(40);
}

/** Lets the digit just typed appear on screen before any slow work starts. */
export const nextFrame = (): Promise<void> => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

type DotState = 'idle' | 'checking' | 'success';

/** One dot: pops when it fills, ripples while the code is checked, pulses on success. */
function Dot({ index, on, error, state, still }: { index: number; on: boolean; error?: boolean; state: DotState; still: boolean }) {
  const c = useColors();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    cancelAnimation(scale);
    if (state === 'success') scale.value = withSequence(withTiming(1.6, { duration: 110 }), withSpring(1));
    else if (state === 'checking') {
      scale.value = withDelay(index * 70, withRepeat(withSequence(withTiming(1.35, { duration: 220 }), withTiming(1, { duration: 220 })), -1));
    } else if (on) scale.value = withSequence(withTiming(1.5, { duration: 70 }), withSpring(1, { damping: 9, stiffness: 260 }));
    else scale.value = withTiming(1, { duration: 80 });
  }, [on, state, still, index, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const tone = error ? c.error : state === 'success' ? '#FF4E8C' : c.textPrimary;
  return (
    <Animated.View style={[{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: on || error ? tone : c.textSecondary, backgroundColor: on ? tone : 'transparent' }, pop]} />
  );
}

/** Dots that fill as digits are typed. Error = red dots plus a one-time shake (still when Reduce Motion is on). */
export function PasscodeDots({ slots, filled, error, shakeKey, state = 'idle' }: { slots: number; filled: number; error?: boolean; shakeKey?: number; state?: DotState }) {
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
      {Array.from({ length: slots }).map((_, i) => (
        <Dot key={i} index={i} on={i < filled} error={error} state={state} still={!!reduce} />
      ))}
    </Animated.View>
  );
}

/** 3x4 keypad, 58pt keys. Bottom-left is the biometric key (inert and labelled when unavailable). */
export function PasscodeKeypad({
  onDigit,
  onDelete,
  disabled,
  onBio,
}: {
  onDigit: (d: string) => void;
  onDelete: () => void;
  disabled?: boolean;
  onBio?: () => void;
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
        {/* No Face ID here (setup, or the device has none): an empty slot, not a dead key. */}
        {onBio ? key('bio', <ScanFace size={26} color={c.textPrimary} />, onBio, 'Use Face ID or fingerprint') : <View style={{ width: 72 }} />}
        {digit('0')}
        {key('del', <Delete size={26} color={c.textPrimary} />, onDelete, 'Delete last digit')}
      </View>
    </View>
  );
}

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';

/** Small grey explanatory line under a Group (prototype 13px / t2). */
export function Footnote({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text style={{ paddingHorizontal: 28, paddingTop: 8, fontSize: 13, lineHeight: 19, color: c.textSecondary }}>
      {children}
    </Text>
  );
}

/** Text action inside a Row (Unblock, Sign out): 44pt tall, label never colour alone. */
export function RowAction({
  label,
  onPress,
  accessibilityLabel,
  busy,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel: string;
  busy?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!busy, busy: !!busy }}
      style={({ pressed }) => ({ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6, opacity: busy ? 0.5 : pressed ? 0.6 : 1 })}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: c.primaryStrong }}>{label}</Text>
    </Pressable>
  );
}

export function Spacer({ h = 16 }: { h?: number }) {
  return <View style={{ height: h }} />;
}

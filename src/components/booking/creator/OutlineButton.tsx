import React from 'react';
import { ActivityIndicator, Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useColors, useAppTheme } from '../../../context/ThemeContext';

/** Secondary button: quiet fill, or a red outline for destructive choices. */
export function OutlineButton({
  title,
  onPress,
  danger,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  danger?: boolean;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const { isDark } = useAppTheme();
  const red = isDark ? '#FF8A93' : '#C8202F';
  const fg = danger ? red : c.textPrimary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: 24,
          paddingHorizontal: 16,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: danger ? 'transparent' : c.surface,
          borderWidth: danger ? 1.5 : 0,
          borderColor: red,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ fontSize: 15.5, fontWeight: '600', color: fg }}>{title}</Text>}
    </Pressable>
  );
}

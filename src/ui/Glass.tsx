import React from 'react';
import { Platform, StyleSheet, UIManager, View, requireNativeComponent, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '../context/ThemeContext';

type NativeProps = { dark: boolean; style?: StyleProp<ViewStyle> };
const Native = Platform.OS === 'ios' && UIManager.hasViewManagerConfig('HopeGlass') ? requireNativeComponent<NativeProps>('HopeGlass') : null;

/** Frosted glass behind a bar. Android has no cheap live blur, so there it is nearly solid and stays easy to read. */
export function Glass({ style }: { style?: StyleProp<ViewStyle> }) {
  const { isDark } = useAppTheme();
  const veil = Native ? (isDark ? 'rgba(11,11,15,0.52)' : 'rgba(255,255,255,0.6)') : isDark ? 'rgba(11,11,15,0.95)' : 'rgba(255,255,255,0.95)';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      {Native ? <Native dark={isDark} style={StyleSheet.absoluteFill} /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: veil }]} />
    </View>
  );
}

import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../context/ThemeContext';

/** A breath of the brand colour at the very top of a page. It fades out before any text needs to be read over it. */
export function BrandGlow({ height = 260 }: { height?: number }) {
  const { isDark, colors } = useAppTheme();
  const { white } = colors;
  const on = isDark ? 0.16 : 0.11;
  return (
    <View pointerEvents="none" style={[styles.glow, { height }]}>
      <LinearGradient colors={[`rgba(255,78,140,${on})`, 'rgba(255,78,140,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.35, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[`rgba(122,92,255,${on * 0.7})`, 'rgba(122,92,255,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.6, y: 0.9 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[`${white}00`, white]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** The top of a main tab: the page's own colour with the glow behind the title. */
export function BrandBar({ children, sheet, style }: { children: React.ReactNode; /** Colour of the page below. */ sheet?: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[{ paddingTop: insets.top + 6, paddingBottom: 6, backgroundColor: sheet ?? colors.white }, style]}>
      <BrandGlow height={insets.top + 90} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ glow: { position: 'absolute', top: 0, left: 0, right: 0 } });

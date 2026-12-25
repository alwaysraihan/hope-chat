import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

const SHINE = ['rgba(255,255,255,0.30)', 'rgba(255,255,255,0.04)'];

/** Coloured square behind an icon, lit from above, so it reads as an object and not as a flat patch. */
export function IconTile({ color, size = 32, round = 9, glow, style, children }: {
  color: string; size?: number; round?: number;
  /** A soft shadow in the same colour, for the one or two tiles that should stand out. */
  glow?: boolean;
  style?: StyleProp<ViewStyle>; children: React.ReactNode;
}) {
  return (
    <View style={[styles.box, { width: size, height: size, borderRadius: round, backgroundColor: color }, glow && [styles.glow, { shadowColor: color }], style]}>
      <LinearGradient pointerEvents="none" colors={SHINE} style={[StyleSheet.absoluteFill, { borderRadius: round }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  glow: { shadowOpacity: 0.35, shadowRadius: 7, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
});

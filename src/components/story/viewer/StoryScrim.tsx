/** Ported from Hopenity Story/src/components/StoryScrim. */
import React, { memo } from 'react';
import { StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

/** A soft shade over the top of the picture, so the white bars, name and buttons read on a bright photo. */
export const StoryScrim = memo(() => (
  <LinearGradient colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)']} style={styles.scrim} pointerEvents="none" />
));
StoryScrim.displayName = 'StoryScrim';

const styles = StyleSheet.create({ scrim: { position: 'absolute', top: 0, left: 0, right: 0, height: 120 } });

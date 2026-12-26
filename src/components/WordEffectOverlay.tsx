import React from 'react';
import { StyleSheet, View } from 'react-native';
import EffectPlayer, { effectOfEmoji } from './expression/EffectPlayer';

/**
 * Plays over the chat when a message contains a word with an effect: the full effect for the built-in words,
 * the person's own emoji for the words they added. `burstId` changes every time, so the same word plays again.
 */
const WordEffectOverlay = ({ emoji, burstId }: { emoji: string | null; burstId: number }) =>
  emoji ? (
    <View pointerEvents="none" style={styles.overlay} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <EffectPlayer effect={effectOfEmoji(emoji)} emoji={emoji} playKey={burstId} />
    </View>
  ) : null;

const styles = StyleSheet.create({ overlay: { ...StyleSheet.absoluteFill, zIndex: 999 } });

export default WordEffectOverlay;

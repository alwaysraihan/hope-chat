/**
 * A short paper sound played in time with an opening animation.
 * Mounted paused so it is loaded before it is needed; it plays once when `play` turns true.
 * Follows the phone's silent switch and never stops the user's own music.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import Video from 'react-native-video';

const SOUNDS = {
  envelope: require('../../assets/audio/chithi-envelope.mp3'),
  unfold: require('../../assets/audio/chithi-unfold.mp3'),
};

export default function ChithiSound({ name, play }: { name: keyof typeof SOUNDS; play: boolean }) {
  return (
    <Video
      source={SOUNDS[name]}
      paused={!play}
      repeat={false}
      ignoreSilentSwitch="obey"
      mixWithOthers="mix"
      disableFocus
      style={styles.hidden}
    />
  );
}

const styles = StyleSheet.create({ hidden: { position: 'absolute', width: 0, height: 0 } });

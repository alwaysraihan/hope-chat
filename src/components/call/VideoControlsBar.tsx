import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import CallButton from './CallButton';

export type VideoControl = {
  key: string;
  icon: (color: string, size: number) => React.ReactNode;
  accessibilityLabel: string;
  onPress: () => void;
  active?: boolean;
  tone?: 'end';
};

/** Video-call controls: one row of round buttons, never wrapping. */
const VideoControlsBar: React.FC<{ controls: VideoControl[] }> = ({ controls }) => {
  const { width } = useWindowDimensions();
  const size = width >= 390 ? 56 : 52;
  return (
    <View style={styles.bar} accessibilityRole="toolbar">
      {controls.map(c => (
        <CallButton
          key={c.key}
          size={size}
          icon={color => c.icon(color, 24)}
          accessibilityLabel={c.accessibilityLabel}
          onPress={c.onPress}
          active={c.active}
          tone={c.tone}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    paddingVertical: 12,
    marginHorizontal: 6,
    marginBottom: 6,
    borderRadius: 40,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
});

export default VideoControlsBar;

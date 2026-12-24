import React, { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { CallButtonSize } from './CallButton';
import { callControlLayout } from './callControlLayout';

/** Glass bar the call controls float on, in thumb reach. */
const CallControlsBar: React.FC<{ children: React.ReactNode; dimmed?: boolean }> = ({ children, dimmed }) => {
  const { width } = useWindowDimensions();
  // The room the screen actually gives the bar. Screens pad it at the sides, so sizing from the
  // window width made the buttons too big for the bar and they touched on a 360 dp phone.
  const [room, setRoom] = useState(0);
  const count = React.Children.toArray(children).length;
  // Tablets: keep the buttons together in thumb reach.
  const barWidth = Math.min(room || width, 520);
  const { size, gap, marginH, padH } = callControlLayout(barWidth, count);
  return (
    <CallButtonSize.Provider value={size}>
      <View style={styles.room} onLayout={e => setRoom(Math.round(e.nativeEvent.layout.width))}>
        <View
          style={[styles.bar, { columnGap: gap, marginHorizontal: marginH, paddingHorizontal: padH }, (room || width) > barWidth && { width: barWidth, alignSelf: 'center' }, dimmed && styles.dimmed]}
          accessibilityRole="toolbar"
        >
          {children}
        </View>
      </View>
    </CallButtonSize.Provider>
  );
};

const styles = StyleSheet.create({
  room: { alignSelf: 'stretch' },
  bar: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    // Tablets: keep the buttons together in thumb reach.
    alignSelf: 'stretch',
    paddingVertical: 18,
    marginBottom: 24,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  dimmed: { opacity: 0.9 },
});
export default CallControlsBar;

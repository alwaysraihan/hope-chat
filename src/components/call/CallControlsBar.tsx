import React from 'react';
import { StyleSheet, View } from 'react-native';

/** Glass bar the call controls float on, in thumb reach. */
const CallControlsBar: React.FC<{ children: React.ReactNode; dimmed?: boolean }> = ({ children, dimmed }) => (
  <View style={[styles.bar, dimmed && styles.dimmed]} accessibilityRole="toolbar">
    {children}
  </View>
);

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 16,
    justifyContent: 'space-around',
    paddingVertical: 18,
    marginHorizontal: 4,
    marginBottom: 24,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  dimmed: { opacity: 0.9 },
});
export default CallControlsBar;

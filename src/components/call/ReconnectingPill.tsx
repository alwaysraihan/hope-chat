import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

/** Calm amber-dot pill. The dot is decoration; the words carry the meaning. */
const ReconnectingPill: React.FC<{ label?: string }> = ({ label = 'Reconnecting…' }) => (
  <View style={styles.pill} accessible accessibilityLiveRegion="polite" accessibilityLabel={label}>
    <View style={styles.dot} />
    <Text style={styles.text}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 14,
    minHeight: 36,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFB020' },
  text: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
export default ReconnectingPill;

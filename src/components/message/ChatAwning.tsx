import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

/** Scallops hanging from the header, like the awning of a small shop. Decoration only. */
export default function ChatAwning({ colors, ink }: { colors: [string, string]; ink: string }) {
  const [width, setWidth] = useState(0);
  const count = Math.max(9, Math.round(width / 42));
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={e => setWidth(e.nativeEvent.layout.width)} style={styles.row}>
      {width > 0 ? Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.scallop, { backgroundColor: colors[i % 2], borderColor: ink }]} />
      )) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Starts on the header's bottom line.
  row: { position: 'absolute', left: 0, right: 0, bottom: -20, height: 20, flexDirection: 'row' },
  scallop: { flex: 1, borderWidth: 2, borderTopWidth: 0, marginHorizontal: -1, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
});

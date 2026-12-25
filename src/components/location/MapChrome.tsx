/** What lies over and under a full-screen map, the same for choosing a place and for looking at one. */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';
import { MAP_PANEL_OVERLAP } from '../../services/location/mapHtml';
import { Press } from '../../ui/motion';

/** Close button and title, floating on the map. */
export function MapTop({ title, closeLabel, onClose }: { title: string; closeLabel: string; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.top, { top: insets.top + 6 }]}>
      <Press scale={0.88} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} style={[styles.round, styles.lifted, { backgroundColor: c.cardBg }]}>
        <X size={21} color={c.textPrimary} strokeWidth={2.3} />
      </Press>
      <View pointerEvents="none" style={styles.middle}>
        <View style={[styles.title, styles.lifted, { backgroundColor: c.cardBg }]}>
          <Text numberOfLines={1} accessibilityRole="header" style={{ fontSize: 15.5, fontWeight: '700', color: c.textPrimary }}>{title}</Text>
        </View>
      </View>
      <View style={styles.round} />
    </View>
  );
}

/** Round button at the bottom right of the map, above the panel. */
export function MapButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  const c = useColors();
  return (
    <Press scale={0.88} feel="light" onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.round, styles.corner, styles.lifted, { backgroundColor: c.cardBg }]}>
      {children}
    </Press>
  );
}

/** Rounded panel that reaches a little over the map. */
export function MapPanel({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return <View style={[styles.panel, { backgroundColor: c.background }]}>{children}</View>;
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center' },
  middle: { flex: 1, alignItems: 'center', paddingHorizontal: 10 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { height: 38, borderRadius: 19, paddingHorizontal: 16, justifyContent: 'center' },
  corner: { position: 'absolute', right: 14, bottom: MAP_PANEL_OVERLAP + 26 },
  lifted: { shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  panel: {
    marginTop: -MAP_PANEL_OVERLAP, maxHeight: '60%', borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: -3 }, elevation: 8,
  },
});

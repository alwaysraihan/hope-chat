/** Top of the Book tab: one of the two things you can book. Tap to see only the people who offer it. */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../../context/ThemeContext';
import { ServiceIcon, serviceColors, type Service } from './serviceColors';

export function ServiceTile({ service, title, sub, active, onPress }: {
  service: Service;
  title: string;
  sub: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors: c, isDark } = useAppTheme();
  const tone = serviceColors(service, isDark);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${title}. ${sub}`}
      style={({ pressed }) => [s.tile, { backgroundColor: tone.tint, borderColor: active ? tone.solid : tone.tint, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <View style={[s.icon, { backgroundColor: tone.solid }]}>
        <ServiceIcon service={service} size={19} />
      </View>
      <View style={s.text}>
        <Text style={[s.title, { color: c.textPrimary }]} numberOfLines={1}>{title}</Text>
        <Text style={[s.sub, { color: c.textSecondary }]} numberOfLines={2}>{sub}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 20, borderWidth: 2, paddingVertical: 10, paddingHorizontal: 10 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 13, lineHeight: 18 },
});

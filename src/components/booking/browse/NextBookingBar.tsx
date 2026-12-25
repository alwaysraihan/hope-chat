/** Top of the Book tab when you have a call coming up: who and when. Opens My bookings. */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Avatar } from '../../../ui';
import { useColors } from '../../../context/ThemeContext';

export function NextBookingBar({ name, uri, title, when, onPress }: { name: string; uri?: string | null; title: string; when: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${name}, ${when}`}
      style={({ pressed }) => [s.bar, { backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 }]}
    >
      <Avatar uri={uri} name={name} size={44} />
      <View style={s.text}>
        <Text style={[s.title, { color: c.textSecondary }]} numberOfLines={1}>{title}</Text>
        <Text style={[s.when, { color: c.textPrimary }]} numberOfLines={1}>{when}</Text>
        <Text style={[s.title, { color: c.textSecondary }]} numberOfLines={1}>{name}</Text>
      </View>
      <ChevronRight size={20} color={c.textSecondary} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, padding: 12 },
  text: { flex: 1 },
  title: { fontSize: 13 },
  when: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
});

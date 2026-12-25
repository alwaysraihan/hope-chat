/** A category nobody has been added to yet: says so plainly and leads back to people you can book. */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Users, type LucideIcon } from 'lucide-react-native';
import { useAppTheme } from '../../../context/ThemeContext';
import { Button, type } from '../../../ui';
import { serviceColors } from './serviceColors';

export function CategoryEmpty({ icon: Icon = Users, name, bn, onAll }: { icon?: LucideIcon | null; name: string; bn: boolean; onAll: () => void }) {
  const { colors: c, isDark } = useAppTheme();
  const tone = serviceColors('call', isDark);
  const Mark = Icon ?? Users;
  return (
    <View style={s.wrap}>
      <View style={[s.halo, { backgroundColor: tone.tint }]}>
        <View style={[s.mark, { backgroundColor: tone.solid }]}>
          <Mark size={34} color="#fff" strokeWidth={2} />
        </View>
      </View>
      <Text style={[type.title, s.center, { color: c.textPrimary }]} accessibilityRole="header">{name}</Text>
      <Text style={[type.sub, s.center, { color: c.textSecondary }]}>
        {bn ? 'এখানে এখনো কেউ যোগ দেয়নি। কেউ যোগ দিলে এখানেই দেখতে পাবে।' : 'No one has joined this category yet. When someone does, you will find them here.'}
      </Text>
      <View style={s.action}>
        <Button title={bn ? 'সবাইকে দেখাও' : 'See everyone'} onPress={onAll} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', paddingHorizontal: 36, paddingTop: 72, gap: 8 },
  halo: { width: 128, height: 128, borderRadius: 64, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  mark: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  action: { alignSelf: 'stretch', marginTop: 16 },
});

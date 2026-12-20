import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../../context/ThemeContext';
import { Avatar } from '../../../ui';
import { StatusChip } from './StatusChip';

/** One request waiting for the creator (prototype bk-item). */
export function NeedsYouRow({ name, line, onPress }: { name: string; line: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${line}. Waiting for approval. Opens the request.`}
      style={({ pressed }) => ({ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: pressed ? c.surface2 : 'transparent' })}
    >
      <Avatar name={name} size={44} />
      <View style={{ flex: 1, gap: 6 }}>
        <View>
          <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }}>{name}</Text>
          <Text style={{ fontSize: 13.5, color: c.textSecondary }}>{line}</Text>
        </View>
        <StatusChip kind="wait" label="Waiting for approval" />
      </View>
    </Pressable>
  );
}

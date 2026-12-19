import React from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import { banglishPhrase } from '../../services/v2/interactive';

/**
 * Row above the composer while typing Banglish. "Keep" is always first; nothing changes by itself.
 * Works offline. Renders nothing when there is nothing to offer.
 */
export default function BanglishToggle({ text, onPick, onKeep }: { text: string; onPick: (bangla: string) => void; onKeep: () => void }) {
  const c = useColors();
  const bangla = banglishPhrase(text);
  if (!bangla) return null;
  const chip = { minHeight: 44, maxWidth: 260, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' as const };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
      <Pressable onPress={onKeep} accessibilityRole="button" accessibilityLabel={`Keep what you typed: ${text.trim()}`} style={[chip, { backgroundColor: c.surface2 }]}>
        <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: '600' }}>{`Keep: ${text.trim()}`}</Text>
      </Pressable>
      <Pressable onPress={() => onPick(bangla)} accessibilityRole="button" accessibilityLabel={`Change to বাংলা: ${bangla}`} style={[chip, { backgroundColor: c.textPrimary }]}>
        <Text numberOfLines={1} style={{ color: c.background, fontSize: 14.5, fontWeight: '700' }}>{bangla}</Text>
      </Pressable>
    </ScrollView>
  );
}

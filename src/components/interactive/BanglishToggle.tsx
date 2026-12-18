import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import { banglishSuggestion } from '../../services/v2/interactive';

/**
 * Bar above the keyboard while typing Banglish. "Keep what you typed" is always first; nothing changes by itself.
 * onPick(word, bangla): replace the trailing `word` of the text with `bangla`. Works offline. Returns null when nothing to offer.
 */
export default function BanglishToggle({ text, enabled = true, onPick, onKeep }: { text: string; enabled?: boolean; onPick: (word: string, bangla: string) => void; onKeep?: () => void }) {
  const c = useColors();
  const s = enabled ? banglishSuggestion(text) : null;
  if (!s) return null;
  const chip = { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center' as const, backgroundColor: c.surface2 };
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 6 }}>
      <Pressable onPress={onKeep} accessibilityRole="button" accessibilityLabel={`Keep what you typed: ${s.word}`} style={chip}>
        <Text style={{ color: c.textPrimary, fontWeight: '600' }}>{`Keep: ${s.word}`}</Text>
      </Pressable>
      <Pressable onPress={() => onPick(s.word, s.bangla)} accessibilityRole="button" accessibilityLabel={`Change to বাংলা: ${s.bangla}`} style={[chip, { backgroundColor: c.primaryStrong }]}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>{s.bangla}</Text>
      </Pressable>
    </View>
  );
}

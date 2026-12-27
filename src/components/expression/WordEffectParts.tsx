import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useColors } from '../../hooks/useColors';
import { Button, NavHeader } from '../../ui';
import type { WordPreset } from '../../services/v2/expression';
import EmojiGlyph from '../emoji/EmojiGlyph';
import { emojiText } from '../emoji/EmojiText';
import EffectPlayer, { EffectIcon, effectOfEmoji } from './EffectPlayer';

/** What a custom word will look like. Tap to see it again. */
export function EmojiRainPreview({ emoji, word, replay, height = 168 }: { emoji: string; word: string; replay: number; height?: number }) {
  const c = useColors();
  const [again, setAgain] = useState(0);
  const key = replay * 1000 + again;
  const [seen, setSeen] = useState(-1);
  return (
    <Pressable onPress={() => setAgain(a => a + 1)} accessibilityRole="button" accessibilityLabel={`Preview: ${emoji} for the word ${word || 'your word'}. Tap to play`} style={{ height, marginHorizontal: 14, marginTop: 8, borderRadius: 24, backgroundColor: c.cardBg, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: 14, bottom: 14, maxWidth: '80%', backgroundColor: c.bubbleOut, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderBottomRightRadius: 6 }}>
        <Text style={{ color: c.bubbleTextOut, fontSize: 15 }} numberOfLines={1}>{word || 'Your word'}</Text>
      </View>
      {seen === key ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ position: 'absolute', left: 0, right: 0, top: 26, alignItems: 'center', gap: 6 }}>
          <EmojiGlyph emoji={emoji} size={40} />
          <Text style={{ color: c.textSecondary, fontSize: 13 }}>Tap to play</Text>
        </Animated.View>
      ) : null}
      <EffectPlayer effect={effectOfEmoji(emoji)} emoji={emoji} playKey={key} onDone={() => setSeen(key)} />
    </Pressable>
  );
}

/** Play a built-in word effect on a sample message, with a way back, a caption and a Turn off button. */
export function WordEffectPreview({ preset, visible, onClose, onTurnOff }: { preset: WordPreset | null; visible: boolean; onClose: () => void; onTurnOff: (id: string) => void }) {
  const c = useColors();
  const [key, setKey] = React.useState(0);
  useEffect(() => { if (visible) setKey(k => k + 1); }, [visible]);
  if (!preset) return null;
  const sample = preset.words[1] ?? preset.words[0];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: preset.id === 'eid' ? '#0B3B35' : c.background }} onPress={() => setKey(k => k + 1)} accessible={false}>
        <View style={{ backgroundColor: c.background }}><NavHeader title="Effect Preview" onBack={onClose} /></View>
        <View style={{ flex: 1, justifyContent: 'center', padding: 20, gap: 8 }}>
          <View style={{ alignSelf: 'flex-end', backgroundColor: c.bubbleOut, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }}>
            <Text style={{ color: c.bubbleTextOut, fontSize: 16 }}>কেমন আছিস?</Text>
          </View>
          <View style={{ alignSelf: 'flex-start', backgroundColor: preset.id === 'eid' ? c.bubbleIn : c.cardBg, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }}>
            <Text style={{ color: c.bubbleTextIn, fontSize: 16 }}>{emojiText(`${sample} ${preset.emoji}`, 16)}</Text>
          </View>
        </View>
        <EffectPlayer effect={preset.effect} playKey={key} />
        <View style={{ margin: 14, marginBottom: 34, padding: 12, borderRadius: 18, backgroundColor: c.glass, borderWidth: 0.5, borderColor: c.glassBorder, flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="alert">
          <EffectIcon effect={preset.effect} size={42} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: '700' }}>{preset.title.split(' · ')[0]} effect</Text>
            <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>Tap the screen to play it again.</Text>
          </View>
          <Button title="Turn off" variant="secondary" size="md" onPress={() => { onTurnOff(preset.id); onClose(); }} />
        </View>
      </Pressable>
    </Modal>
  );
}

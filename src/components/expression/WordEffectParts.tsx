import React, { useEffect } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useColors } from '../../hooks/useColors';
import { Button, NavHeader } from '../../ui';
import type { WordPreset } from '../../services/v2/expression';
import EffectPlayer from './EffectPlayer';

function Drop({ emoji, k, play, h }: { emoji: string; k: number; play: number; h: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = 0;
    v.value = withDelay(k * 120, withTiming(1, { duration: 1600, easing: Easing.in(Easing.quad) }));
  }, [play, emoji, k, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value < 0.1 ? v.value * 10 : v.value > 0.85 ? (1 - v.value) / 0.15 : 1, transform: [{ translateY: v.value * (h + 40) }] }));
  return <Animated.Text style={[{ position: 'absolute', left: `${8 + k * 15}%`, top: -40, fontSize: 28 }, st]}>{emoji}</Animated.Text>;
}

/** Emoji rain preview for a custom word. Reduce Motion shows the emoji still in a row. */
export function EmojiRainPreview({ emoji, word, replay, height = 180 }: { emoji: string; word: string; replay: number; height?: number }) {
  const c = useColors();
  const reduced = useReducedMotion();
  return (
    <View style={{ height, marginHorizontal: 14, marginTop: 8, borderRadius: 24, backgroundColor: c.cardBg, overflow: 'hidden' }} accessible accessibilityLabel={`Preview: ${emoji} for the word ${word || 'your word'}`}>
      {reduced ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 24 }}>{[0, 1, 2].map(i => <Text key={i} style={{ fontSize: 30 }}>{emoji}</Text>)}</View>
      ) : (
        [0, 1, 2, 3, 4, 5].map(k => <Drop key={k} emoji={emoji} k={k} play={replay} h={height} />)
      )}
      <View style={{ position: 'absolute', right: 14, bottom: 14, backgroundColor: c.bubbleOut, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderBottomRightRadius: 6 }}>
        <Text style={{ color: c.bubbleTextOut, fontSize: 15 }} numberOfLines={1}>{word || 'Your word'}</Text>
      </View>
    </View>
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
        <View style={{ backgroundColor: c.background }}><NavHeader title="Effect preview" onBack={onClose} /></View>
        <View style={{ flex: 1, justifyContent: 'center', padding: 20, gap: 8 }}>
          <View style={{ alignSelf: 'flex-end', backgroundColor: c.bubbleOut, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }}>
            <Text style={{ color: c.bubbleTextOut, fontSize: 16 }}>কেমন আছিস?</Text>
          </View>
          <View style={{ alignSelf: 'flex-start', backgroundColor: preset.id === 'eid' ? c.bubbleIn : c.cardBg, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }}>
            <Text style={{ color: c.bubbleTextIn, fontSize: 16 }}>{`${sample} ${preset.emoji}`}</Text>
          </View>
        </View>
        <EffectPlayer effect={preset.effect} playKey={key} />
        <View style={{ margin: 14, marginBottom: 34, padding: 12, borderRadius: 18, backgroundColor: c.glass, borderWidth: 0.5, borderColor: c.glassBorder, flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="alert">
          <Text style={{ fontSize: 24 }}>{preset.emoji}</Text>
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

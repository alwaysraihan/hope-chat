import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronRight, X } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Button } from '../../ui';
import { EFFECTS, type EffectDef, type EffectKey } from '../../services/v2/expression';
import EffectPlayer, { EffectBubble } from './EffectPlayer';

type Props = {
  visible: boolean;
  /** The message being sent (shown in the preview). */
  text: string;
  /** Name of the other person, or "the group" (for the one-line note). */
  audience?: string;
  onClose: () => void;
  /** null means send normally. */
  onSend: (effect: EffectKey | null) => void;
};

/** Press and hold send: pick an effect, preview it on the real message, then send. */
export default function SendWithEffectSheet({ visible, text, audience = 'them', onClose, onSend }: Props) {
  const c = useColors();
  const [picked, setPicked] = useState<EffectDef | null>(null);
  const [playKey, setPlayKey] = useState(0);
  const [rm, setRm] = useState(false);
  const close = () => { setPicked(null); onClose(); };
  const choose = (e: EffectDef) => { setPicked(e); setPlayKey(k => k + 1); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={close} accessibilityLabel="Close" accessibilityRole="button">
        <Pressable onPress={e => e.stopPropagation?.()} accessible={false} style={{ backgroundColor: c.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 28, maxHeight: '88%', overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}>
            <Text style={{ flex: 1, color: c.textPrimary, fontSize: 18, fontWeight: '800' }} accessibilityRole="header">{picked ? `${picked.name} preview` : 'Send with effect'}</Text>
            <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <X size={22} color={c.textPrimary} />
            </Pressable>
          </View>
          {!picked ? (
            <ScrollView>
              <View style={{ marginHorizontal: 14, borderRadius: 18, backgroundColor: c.cardBg, overflow: 'hidden' }}>
                {EFFECTS.map((e, i) => (
                  <Pressable key={e.key} onPress={() => choose(e)} accessibilityRole="button" accessibilityLabel={`${e.name}. ${e.blurb}`} style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hairline }}>
                    <Text style={{ fontSize: 26, width: 36, textAlign: 'center' }}>{e.emoji}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '600' }}>{e.name}</Text>
                      <Text style={{ color: c.textSecondary, fontSize: 13 }}>{e.blurb}</Text>
                    </View>
                    <ChevronRight size={18} color={c.textTertiary} />
                  </Pressable>
                ))}
              </View>
              <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 18, paddingHorizontal: 20, paddingVertical: 12 }}>{`Effects play once, for you and ${audience}. The message text is sent as usual, so it always reads fine without the effect.`}</Text>
              <Pressable onPress={() => { setPicked(null); onSend(null); onClose(); }} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}>
                <Text style={{ color: c.primaryStrong, fontSize: 15, fontWeight: '600' }}>Send normally</Text>
              </Pressable>
            </ScrollView>
          ) : (
            <View>
              <View style={{ height: 190, marginHorizontal: 14, borderRadius: 18, backgroundColor: c.cardBg, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 14 }}>
                <EffectBubble effect={picked.key} playKey={playKey} forceReduced={rm}>
                  <View style={{ backgroundColor: c.bubbleOut, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10, maxWidth: 260 }}>
                    <Text style={{ color: c.bubbleTextOut, fontSize: 16 }}>{text || 'Your message'}</Text>
                  </View>
                </EffectBubble>
                <EffectPlayer effect={picked.key} playKey={playKey} forceReduced={rm} />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 8, paddingVertical: 10 }} accessibilityRole="tablist">
                {EFFECTS.map(e => (
                  <Pressable key={e.key} onPress={() => choose(e)} accessibilityRole="tab" accessibilityState={{ selected: e.key === picked.key }} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: e.key === picked.key ? c.primaryStrong : c.surface2 }}>
                    <Text style={{ color: e.key === picked.key ? '#FFFFFF' : c.textPrimary, fontSize: 14, fontWeight: '600' }}>{e.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14 }}>
                <Button title="Replay" variant="secondary" size="md" onPress={() => setPlayKey(k => k + 1)} style={{ flex: 1 }} />
                <Button title={`Reduce Motion: ${rm ? 'on' : 'off'}`} variant="secondary" size="md" onPress={() => { setRm(v => !v); setPlayKey(k => k + 1); }} style={{ flex: 1 }} />
              </View>
              {rm ? <Text style={{ color: c.textSecondary, fontSize: 13, paddingHorizontal: 20, paddingTop: 8 }}>Reduce Motion on: the message gets a soft glow and a label, nothing moves.</Text> : null}
              <Button title="Send with effect" onPress={() => { const k = picked.key; setPicked(null); onSend(k); onClose(); }} style={{ marginHorizontal: 14, marginTop: 12 }} />
              <Pressable onPress={() => setPicked(null)} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}>
                <Text style={{ color: c.primaryStrong, fontSize: 15, fontWeight: '600' }}>Back to effects</Text>
              </Pressable>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

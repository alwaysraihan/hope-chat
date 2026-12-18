import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../hooks/useColors';
import EmojiPanel from './EmojiPanel';

/** -1 is the composer's one-tap button; 0-5 are the long-press reactions. */
export const QUICK_SLOT = -1;

type Props = {
  palette: string[];
  quickReaction: string;
  onPaletteChange: (next: string[]) => void;
  onQuickChange: (emoji: string) => void;
  onReset: () => void;
};

/** Tap a slot, then tap any emoji to swap it. Reset puts the defaults back. */
export default function QuickReactionsEditor({ palette, quickReaction, onPaletteChange, onQuickChange, onReset }: Props) {
  const c = useColors();
  const [slot, setSlot] = useState<number | null>(0);

  const Slot = ({ emoji, index, label }: { emoji: string; index: number; label: string }) => {
    const on = slot === index;
    return (
      <Pressable
        onPress={() => setSlot(index)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${emoji}${on ? ', selected for change' : ''}`}
        accessibilityState={{ selected: on }}
        style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primaryTint : c.surface, borderWidth: 2, borderColor: on ? c.primaryStrong : 'transparent' }}
      >
        <Text style={{ fontSize: 26 }}>{emoji}</Text>
      </Pressable>
    );
  };
  const label = slot === QUICK_SLOT ? 'the one-tap button' : slot !== null ? `slot ${slot + 1}` : '';

  return (
    <View style={{ flex: 1 }}>
      <Text style={{ paddingHorizontal: 24, paddingBottom: 12, fontSize: 14.5, lineHeight: 21, color: c.textSecondary, textAlign: 'center' }}>
        These six appear when you press and hold a message.
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', backgroundColor: c.cardBg, marginHorizontal: 14, borderRadius: 18, paddingVertical: 16 }}>
        {palette.map((e, i) => <Slot key={i} emoji={e} index={i} label={`Slot ${i + 1}`} />)}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.cardBg, marginHorizontal: 14, marginTop: 10, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 16 }}>
        <Slot emoji={quickReaction} index={QUICK_SLOT} label="One-tap button" />
        <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13.5, lineHeight: 19 }}>Sent with one tap from the button next to the message box.</Text>
      </View>
      <Pressable onPress={onReset} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}>
        <Text style={{ color: c.primaryStrong, fontSize: 14.5, fontWeight: '600' }}>Reset to default</Text>
      </Pressable>
      {slot !== null ? (
        <>
          <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', paddingHorizontal: 20, marginBottom: 6 }}>{`Choose an emoji for ${label}`}</Text>
          <View style={{ flex: 1, marginHorizontal: 14, marginBottom: 12, borderRadius: 18, overflow: 'hidden' }}>
            <EmojiPanel
              height="fill"
              hideTone
              noRecents
              onPick={e => {
                if (slot === QUICK_SLOT) onQuickChange(e);
                else { const next = [...palette]; next[slot] = e; onPaletteChange(next); }
              }}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

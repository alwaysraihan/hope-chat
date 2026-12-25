import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useAppTheme } from '../../context/ThemeContext';
import EmojiGlyph from '../emoji/EmojiGlyph';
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
  const { colors: c, isDark } = useAppTheme();
  const accent = isDark ? c.primary : c.primaryStrong;
  const [slot, setSlot] = useState<number | null>(0);

  const card = { backgroundColor: c.cardBg, marginHorizontal: 14, borderRadius: 20 } as const;
  const slotButton = (emoji: string, index: number, name: string, size = 46) => {
    const on = slot === index;
    return (
      <Pressable
        key={index}
        onPress={() => setSlot(index)}
        accessibilityRole="button"
        accessibilityLabel={`${name}: ${emoji}${on ? ', selected for change' : ''}`}
        accessibilityState={{ selected: on }}
        style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primaryTint : 'transparent', borderWidth: 2, borderColor: on ? accent : 'transparent', transform: [{ scale: pressed ? 0.9 : 1 }] })}
      >
        {/* Remounts when the emoji changes, so a swap lands with a small pop. */}
        <Animated.View key={emoji} entering={ZoomIn.duration(180)}><EmojiGlyph emoji={emoji} size={27} /></Animated.View>
      </Pressable>
    );
  };
  const label = slot === QUICK_SLOT ? 'the one-tap button' : slot !== null ? `slot ${slot + 1}` : '';

  return (
    <View style={{ flex: 1 }}>
      <Text style={{ paddingHorizontal: 24, paddingBottom: 12, fontSize: 14.5, lineHeight: 21, color: c.textSecondary, textAlign: 'center' }}>
        Tap one, then pick an emoji to swap it.
      </Text>
      {/* Shown as it looks in a chat: the tray over a held message. */}
      <View style={[card, { paddingHorizontal: 12, paddingTop: 14, paddingBottom: 14 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderRadius: 30, paddingHorizontal: 6, paddingVertical: 5, backgroundColor: c.surface2 }}>
          {palette.map((e, i) => slotButton(e, i, `Slot ${i + 1}`))}
        </View>
        <View style={{ alignSelf: 'flex-start', marginTop: 8, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: c.background, paddingHorizontal: 14, paddingVertical: 9 }}>
          <Text style={{ color: c.textPrimary, fontSize: 15.5 }}>Press and hold a message</Text>
        </View>
      </View>
      <View style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, paddingVertical: 10, paddingHorizontal: 12 }]}>
        {slotButton(quickReaction, QUICK_SLOT, 'One-tap button', 48)}
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '600' }}>One-tap button</Text>
          <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>Next to the message box. Sends right away.</Text>
        </View>
      </View>
      <Pressable onPress={onReset} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}>
        <Text style={{ color: accent, fontSize: 14.5, fontWeight: '600' }}>Reset to default</Text>
      </Pressable>
      {slot !== null ? (
        <>
          <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '600', paddingHorizontal: 20, marginBottom: 6 }}>{`Choose an emoji for ${label}`}</Text>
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

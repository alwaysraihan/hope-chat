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
  const oneTap = slot === QUICK_SLOT;
  const heading = { color: c.textSecondary, fontSize: 13, fontWeight: '600', paddingHorizontal: 28, marginBottom: 6 } as const;

  return (
    <View style={{ flex: 1, paddingTop: 8 }}>
      <Text style={heading} accessibilityRole="header">When You Hold a Message</Text>
      <View style={[card, { padding: 12 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderRadius: 30, paddingHorizontal: 6, paddingVertical: 5, backgroundColor: c.surface2 }}>
          {palette.map((e, i) => slotButton(e, i, `Slot ${i + 1}`))}
        </View>
      </View>

      <Text style={[heading, { marginTop: 18 }]} accessibilityRole="header">One-Tap Button</Text>
      {/* The end of the message bar, as it looks in a chat. The whole card selects it. */}
      <Pressable
        onPress={() => setSlot(QUICK_SLOT)}
        accessibilityRole="button"
        accessibilityLabel={`One-tap button: ${quickReaction}. Sends right away from the message bar${oneTap ? ', selected for change' : '. Tap to change'}`}
        accessibilityState={{ selected: oneTap }}
        style={[card, { padding: 12, gap: 10 }]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, height: 40, borderRadius: 20, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: c.surface2 }}>
            <Text style={{ color: c.textSecondary, fontSize: 15 }}>Message</Text>
          </View>
          <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: oneTap ? accent : 'transparent', backgroundColor: oneTap ? c.primaryTint : 'transparent' }}>
            <Animated.View key={quickReaction} entering={ZoomIn.duration(180)}><EmojiGlyph emoji={quickReaction} size={27} /></Animated.View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>One tap in the chat sends this emoji.</Text>
          <View style={{ minHeight: 32, borderRadius: 16, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: oneTap ? c.primaryTint : c.surface2 }}>
            <Text style={{ color: oneTap ? accent : c.textPrimary, fontSize: 13.5, fontWeight: '600' }}>{oneTap ? 'Pick below' : 'Change'}</Text>
          </View>
        </View>
      </Pressable>

      {slot !== null ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 28, paddingRight: 14, marginTop: 6 }}>
            <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13, fontWeight: '600' }} accessibilityLiveRegion="polite">{oneTap ? 'Pick the one-tap emoji' : `Pick emoji ${slot + 1} of ${palette.length}`}</Text>
            <Pressable onPress={onReset} accessibilityRole="button" accessibilityLabel="Reset all to default" style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' }}>
              <Text style={{ color: accent, fontSize: 14, fontWeight: '600' }}>Reset</Text>
            </Pressable>
          </View>
          <View style={{ flex: 1, marginHorizontal: 14, marginBottom: 12, borderRadius: 18, overflow: 'hidden' }}>
            <EmojiPanel
              height="fill"
              noRecents
              inset={28}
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

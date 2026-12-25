import React from 'react';
import SheetModal, { SheetHandle } from '../../ui/SheetModal';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import EmojiGlyph from '../emoji/EmojiGlyph';
import EmojiPanel from './EmojiPanel';

type Props = {
  visible: boolean;
  onClose: () => void;
  onPick: (emoji: string) => void;
  /** The six quick reactions. */
  quick: string[];
  /** Emoji the person already reacted with (shown selected, with text in the label). */
  mine?: string[];
  onCustomise?: () => void;
  title?: string;
  hint?: string;
};

/** Six one-tap reactions on top, then every emoji with the same Bangla-aware search. */
export default function ReactionPicker({ visible, onClose, onPick, quick, mine = [], onCustomise, title = 'React', hint }: Props) {
  const c = useColors();
  const choose = (e: string) => { onPick(e); onClose(); };
  return (
    <SheetModal visible={visible} onClose={onClose}>
      <View style={{ backgroundColor: c.cardBg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 24 }}>
          <SheetHandle style={{ marginTop: 10 }} />
          <Text style={{ color: c.textPrimary, fontSize: 17, fontWeight: '700', textAlign: 'center', marginTop: 12, marginBottom: hint ? 4 : 12 }} accessibilityRole="header">{title}</Text>
          {hint ? <Text style={{ color: c.textSecondary, fontSize: 13.5, textAlign: 'center', marginBottom: 12, paddingHorizontal: 24 }}>{hint}</Text> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 12, marginBottom: 10 }}>
            {quick.map((e, i) => {
              const on = mine.includes(e);
              return (
                <Pressable key={`${e}-${i}`} onPress={() => choose(e)} accessibilityRole="button" accessibilityLabel={`React with ${e}${on ? ', selected' : ''}`} accessibilityState={{ selected: on }} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.primaryTint : c.surface, borderWidth: on ? 2 : 0, borderColor: c.primaryStrong }}>
                  <EmojiGlyph emoji={e} size={27} />
                </Pressable>
              );
            })}
          </View>
          <EmojiPanel onPick={choose} height={320} hideTone />
          {onCustomise ? (
            <Pressable onPress={() => { onClose(); onCustomise(); }} accessibilityRole="button" style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderTopWidth: 0.5, borderTopColor: c.hairline }}>
              <Text style={{ flex: 1, color: c.primaryStrong, fontSize: 15.5, fontWeight: '600' }}>Customise quick reactions</Text>
              <ChevronRight size={18} color={c.textTertiary} />
            </Pressable>
          ) : null}
      </View>
    </SheetModal>
  );
}

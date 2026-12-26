import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../hooks/useColors';
import EmojiPanel from './EmojiPanel';
import GifPanel from './GifPanel';
import StickerPanel, { type StickerChoice } from './StickerPanel';
import { getStickerPacks, gifsAvailable, loadGifs, markGifsUsed, refreshStickers, type GifInfo } from '../../services/v2/expression';

type Props = {
  onEmoji: (e: string) => void;
  onSticker: (s: StickerChoice) => void;
  onGif: (g: GifInfo) => void;
  onOpenStore?: () => void;
  initial?: 'Stickers' | 'GIFs' | 'Emoji';
  height?: number;
};
const TABS = ['Stickers', 'GIFs', 'Emoji'] as const;
/** No sticker or GIF service yet means emoji only, without dead tabs. */
const liveTabs = () => TABS.filter(t => t === 'Emoji' || (t === 'Stickers' ? getStickerPacks().length > 0 : gifsAvailable()));

/** Stickers | GIFs | Emoji tray that replaces the keyboard area under the composer. */
export default function ExpressionTray({ onEmoji, onSticker, onGif, onOpenStore, initial = 'Emoji', height = 340 }: Props) {
  const c = useColors();
  const [tabs, setTabs] = useState(liveTabs);
  // Ask the server what exists, then show only the tabs that work.
  useEffect(() => {
    let live = true;
    Promise.all([refreshStickers(), loadGifs('')]).then(() => { if (live) setTabs(liveTabs()); });
    return () => { live = false; };
  }, []);
  const [tab, setTab] = useState<(typeof TABS)[number]>(initial);
  return (
    <View style={{ backgroundColor: c.cardBg, paddingTop: 8 }}>
      {tabs.length > 1 ? <View style={{ flexDirection: 'row', marginHorizontal: 16, marginBottom: 8, padding: 2, borderRadius: 12, backgroundColor: c.surface2 }} accessibilityRole="tablist">
        {tabs.map(t => (
          <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t ? c.cardBg : 'transparent' }}>
            <Text style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: tab === t ? '700' : '500' }}>{t}</Text>
          </Pressable>
        ))}
      </View> : null}
      {tab === 'Stickers' ? <StickerPanel onPick={onSticker} onOpenStore={onOpenStore} height={height} /> : null}
      {tab === 'GIFs' ? <GifPanel onPick={g => { markGifsUsed(); onGif(g); }} height={height} /> : null}
      {tab === 'Emoji' ? <EmojiPanel onPick={onEmoji} height={height} /> : null}
    </View>
  );
}

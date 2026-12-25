import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Plus } from 'lucide-react-native';
import StickerView from '../stickers/StickerView';
import { useColors } from '../../hooks/useColors';
import { getExpressionPrefs, getInstalledPackIds, getStickerPacks, refreshStickers } from '../../services/v2/expression';

export type StickerChoice = { packId: string; stickerId: string; glyph: string };
type Props = { onPick: (s: StickerChoice) => void; onOpenStore?: () => void; height?: number };

/** Installed packs under the message. Only the pack you are looking at animates. */
export default function StickerPanel({ onPick, onOpenStore, height = 300 }: Props) {
  const c = useColors();
  const [installed, setInstalled] = useState(() => new Set(getInstalledPackIds()));
  const [, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    refreshStickers().then(ok => { if (live && ok) { setInstalled(new Set(getInstalledPackIds())); setTick(n => n + 1); } });
    return () => { live = false; };
  }, []);
  const packs = getStickerPacks().filter(p => installed.has(p.id));
  const [sel, setSel] = useState(0);
  const prefs = getExpressionPrefs();
  const cell = Math.floor((useWindowDimensions().width - 24) / 4);
  const pack = packs[Math.min(sel, packs.length - 1)];

  return (
    <View style={{ height, backgroundColor: c.cardBg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12 }} accessibilityRole="tablist">
          {packs.map((p, i) => (
            <Pressable key={p.id} onPress={() => setSel(i)} accessibilityRole="tab" accessibilityLabel={p.name} accessibilityState={{ selected: i === sel }} style={{ width: 52, height: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2.5, borderBottomColor: i === sel ? c.primaryStrong : 'transparent' }}>
              <StickerView text={p.emoji} size={42} icon />
            </Pressable>
          ))}
        </ScrollView>
        {onOpenStore ? (
          <Pressable onPress={onOpenStore} accessibilityRole="button" accessibilityLabel="Sticker store" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Plus size={22} color={c.primaryStrong} />
          </Pressable>
        ) : null}
      </View>
      {pack ? (
        <ScrollView key={pack.id} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12 }}>
          <Text style={{ color: c.textSecondary, fontSize: 12.5, fontWeight: '600', paddingHorizontal: 4, paddingVertical: 6 }}>{pack.name}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {pack.stickers.map((g, i) => (
              <Pressable key={`${g}-${i}`} onPress={() => onPick({ packId: pack.id, stickerId: `${pack.id}-${i}`, glyph: g })} accessibilityRole="button" accessibilityLabel={`Send sticker ${g}`} style={({ pressed }) => ({ width: cell, height: cell, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
                <StickerView text={g} size={cell - 10} animate={pack.animated && prefs.animateStickers} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 }}>
          <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>No sticker packs yet</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>{onOpenStore ? 'Open the store to add one.' : 'Sticker packs are not available yet.'}</Text>
        </View>
      )}
    </View>
  );
}

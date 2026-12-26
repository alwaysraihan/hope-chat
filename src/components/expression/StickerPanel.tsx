import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Clock3, Plus } from 'lucide-react-native';
import { Press } from '../../ui/motion';
import StickerView from '../stickers/StickerView';
import { useColors } from '../../hooks/useColors';
import { useLanguage } from '../../context/LanguageContext';
import { addRecentSticker, getExpressionPrefs, getInstalledPackIds, getRecentStickers, getStickerPacks, packName, refreshStickers } from '../../services/v2/expression';

export type StickerChoice = { packId: string; stickerId: string; glyph: string };
type Props = { onPick: (s: StickerChoice) => void; onOpenStore?: () => void; height?: number };
const RECENT = 'recent';

const mine = () => {
  const ids = getInstalledPackIds();
  return getStickerPacks().filter(p => ids.includes(p.id));
};

/** The packs a person has, one at a time. The pack that opens says hello: each sticker moves once, one after another. */
export default function StickerPanel({ onPick, onOpenStore, height = 300 }: Props) {
  const c = useColors();
  const bn = useLanguage().lang === 'bn';
  const [packs, setPacks] = useState(mine);
  const [recents] = useState(getRecentStickers);
  useEffect(() => {
    let live = true;
    refreshStickers().then(ok => { if (live && ok) setPacks(mine()); });
    return () => { live = false; };
  }, []);
  const [sel, setSel] = useState<string | null>(null);
  const animate = getExpressionPrefs().animateStickers;
  const cell = Math.floor((useWindowDimensions().width - 20) / 4);
  const pack = sel === RECENT ? null : packs.find(p => p.id === sel) ?? packs[0];
  const shown = pack ? pack.stickers : recents;
  const open = pack ? pack.id : RECENT;

  const pick = (g: string, i: number) => { addRecentSticker(g); onPick({ packId: open, stickerId: `${open}-${i}`, glyph: g }); };
  return (
    <View style={{ height, backgroundColor: c.cardBg }}>
      {shown.length ? (
        <ScrollView key={open} showsVerticalScrollIndicator={false} contentContainerStyle={s.page}>
          <Text style={[s.head, { color: c.textSecondary }]} accessibilityRole="header">{pack ? packName(pack, bn) : bn ? 'সম্প্রতি' : 'Recent'}</Text>
          <View style={s.grid}>
            {shown.map((g, i) => (
              <Press scale={1.12} feel="light" key={g} onPress={() => pick(g, i)} accessibilityRole="button" accessibilityLabel={g.startsWith('http') ? `Send sticker ${i + 1} from ${pack?.name ?? 'recent'}` : `Send sticker ${g}`} style={[s.cell, { width: cell, height: cell }]}>
                <StickerView text={g} size={cell - 8} animate={animate && i < 12} delay={i * 60} />
              </Press>
            ))}
          </View>
        </ScrollView>
      ) : (
        <View style={s.none}>
          <Text style={[s.noneTitle, { color: c.textPrimary }]}>{bn ? 'কোনো স্টিকার প্যাক নেই' : 'No sticker packs'}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>{bn ? '+ চাপ দিয়ে একটা যোগ করুন।' : 'Tap + to add one.'}</Text>
        </View>
      )}
      <View style={[s.bar, { borderTopColor: c.hairline }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs} accessibilityRole="tablist">
          {recents.length ? (
            <Press scale={0.9} feel="select" onPress={() => setSel(RECENT)} accessibilityRole="tab" accessibilityLabel={bn ? 'সম্প্রতি' : 'Recent'} accessibilityState={{ selected: open === RECENT }} style={[s.tab, open === RECENT ? { backgroundColor: c.primaryTint } : null]}>
              <Clock3 size={23} color={open === RECENT ? c.textPrimary : c.textSecondary} strokeWidth={2.1} />
            </Press>
          ) : null}
          {packs.map(p => (
            <Press key={p.id} scale={0.9} feel="select" onPress={() => setSel(p.id)} accessibilityRole="tab" accessibilityLabel={packName(p, bn)} accessibilityState={{ selected: p.id === open }} style={[s.tab, p.id === open ? { backgroundColor: c.primaryTint } : null]}>
              <StickerView text={p.emoji} size={44} />
            </Press>
          ))}
        </ScrollView>
        {onOpenStore ? (
          <Press scale={0.9} onPress={onOpenStore} accessibilityRole="button" accessibilityLabel={bn ? 'স্টিকার শপ' : 'Sticker shop'} style={s.tab}>
            <Plus size={23} color={c.textPrimary} strokeWidth={2.1} />
          </Press>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: 10, paddingBottom: 12 },
  head: { fontSize: 13, fontWeight: '700', paddingHorizontal: 8, paddingTop: 6, paddingBottom: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingRight: 8 },
  tabs: { paddingHorizontal: 10, paddingVertical: 4, gap: 4 },
  tab: { width: 48, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  none: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 },
  noneTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
});

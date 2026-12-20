import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View, Pressable } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { Search } from 'lucide-react-native';
import { NavHeader, Group, Row, EmptyState } from '../ui';
import { useColors } from '../hooks/useColors';
import { Dialog } from '../components/AppDialog';
import { Toast } from '../components/Toast';
import { AnimatedGlyph } from '../components/expression/StickerPanel';
import {
  getExpressionPrefs,
  getInstalledPackIds,
  getStickerPacks,
  refreshStickers,
  setExpressionPrefs,
  setPackInstalled,
  type StickerPackInfo,
} from '../services/v2/expression';

const TABS = ['Featured', 'Bangla', 'Festive'] as const;

/** Sticker store. Packs show their size in MB, and Added is said in words, not just colour. */
export default function StickerStoreScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const [packs, setPacks] = useState(() => getStickerPacks());
  useEffect(() => {
    let live = true;
    refreshStickers().then(ok => { if (live && ok) { setPacks(getStickerPacks()); setInstalled(new Set(getInstalledPackIds())); } });
    return () => { live = false; };
  }, []);
  const [installed, setInstalled] = useState(() => new Set(getInstalledPackIds()));
  const [prefs, setPrefs] = useState(() => getExpressionPrefs());
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]>('Featured');

  const list = packs.filter(p => (q.trim() ? p.name.toLowerCase().includes(q.trim().toLowerCase()) : p.category === tab));
  const patch = (p: Partial<typeof prefs>) => setPrefs(setExpressionPrefs(p));

  const add = (p: StickerPackInfo) => setInstalled(new Set(setPackInstalled(p.id, true)));
  const get = async (p: StickerPackInfo) => {
    if (installed.has(p.id)) return;
    const net = await NetInfo.fetch().catch(() => null);
    if (prefs.gifWifiOnly && net?.type === 'cellular') {
      Dialog.alert('Wi-Fi only is on', `${p.name} is ${p.sizeMb} MB. Download it on mobile data anyway?`, [
        { text: 'Wait for Wi-Fi', style: 'cancel' },
        { text: 'Download', onPress: () => { add(p); Toast.success(`${p.name} added`); } },
      ]);
      return;
    }
    add(p);
    Toast.success(`${p.name} added`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Sticker store" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 14, marginBottom: 10, paddingHorizontal: 12, height: 44, borderRadius: 12, backgroundColor: c.cardBg, gap: 8 }}>
          <Search size={18} color={c.textSecondary} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search packs" placeholderTextColor={c.placeholder} accessibilityLabel="Search sticker packs" style={{ flex: 1, fontSize: 15, color: c.textPrimary, paddingVertical: 0 }} />
        </View>
        {!q ? (
          <View style={{ flexDirection: 'row', marginHorizontal: 14, marginBottom: 12, padding: 2, borderRadius: 12, backgroundColor: c.surface2 }} accessibilityRole="tablist">
            {TABS.map(t => (
              <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t ? c.cardBg : 'transparent' }}>
                <Text style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: tab === t ? '700' : '500' }}>{t}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {packs.length === 0 ? (
          <EmptyState title="Sticker packs are not available yet" body="Stickers and emoji in the chat keep working as usual." />
        ) : list.length === 0 ? (
          <EmptyState title="No packs found" body="Try another word." />
        ) : (
          <Group>
            {list.map((p, i) => {
              const got = installed.has(p.id);
              return (
                <View key={p.id} style={{ minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hairline }}>
                  <View style={{ width: 48, alignItems: 'center' }}>
                    {Array.from(p.emoji).length > 3 ? (
                      <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.5} style={{ fontSize: 17, lineHeight: 22, textAlign: 'center', fontWeight: '700', color: c.textPrimary }}>{p.emoji}</Text>
                    ) : (
                      <AnimatedGlyph glyph={p.emoji} size={30} animate={p.animated && prefs.animateStickers} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '600' }}>{p.name}</Text>
                    <Text style={{ color: c.textSecondary, fontSize: 13 }} numberOfLines={1}>{`${p.stickers.slice(0, 4).join(' ')}${p.sizeMb ? ` · ${p.sizeMb} MB` : ''}${p.animated ? ' · Animated' : ''}`}</Text>
                  </View>
                  <Pressable onPress={() => void get(p)} disabled={got} accessibilityRole="button" accessibilityLabel={got ? `${p.name}, added` : `Get ${p.name}, ${p.sizeMb} megabytes`} accessibilityState={{ disabled: got }} style={{ minHeight: 44, minWidth: 76, paddingHorizontal: 14, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: got ? c.surface2 : c.primaryStrong }}>
                    <Text style={{ color: got ? c.textPrimary : '#FFFFFF', fontWeight: '700', fontSize: 14 }}>{got ? 'Added' : 'Get'}</Text>
                  </Pressable>
                </View>
              );
            })}
          </Group>
        )}
        <Group style={{ marginTop: 12 }}>
          <Row first title="Download on Wi-Fi only" subtitle="Saves mobile data" toggle={{ value: prefs.gifWifiOnly, onChange: v => patch({ gifWifiOnly: v }) }} />
          <Row title="Animate stickers automatically" subtitle="Off shows them still until you tap" toggle={{ value: prefs.animateStickers, onChange: v => patch({ animateStickers: v }) }} />
        </Group>
      </ScrollView>
    </View>
  );
}

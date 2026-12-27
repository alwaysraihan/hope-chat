import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { Search } from 'lucide-react-native';
import { NavHeader, Group, Row, EmptyState } from '../ui';
import { Press } from '../ui/motion';
import { useLanguage } from '../context/LanguageContext';
import { useColors } from '../hooks/useColors';
import { Dialog } from '../components/AppDialog';
import { Toast } from '../components/Toast';
import StickerView from '../components/stickers/StickerView';
import {
  getExpressionPrefs,
  getInstalledPackIds,
  getStickerPacks,
  packName,
  refreshStickers,
  setExpressionPrefs,
  setPackInstalled,
  type StickerPackInfo,
} from '../services/v2/expression';

/** Sticker shop: every pack with a taste of it. Added is said in words, not just colour, and a second tap takes it away. */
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
  const bn = useLanguage().lang === 'bn';

  const list = packs.filter(p => `${p.name} ${p.nameBn ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const patch = (p: Partial<typeof prefs>) => setPrefs(setExpressionPrefs(p));

  const add = (p: StickerPackInfo) => setInstalled(new Set(setPackInstalled(p.id, true)));
  const get = async (p: StickerPackInfo) => {
    if (installed.has(p.id)) {
      setInstalled(new Set(setPackInstalled(p.id, false)));
      Toast.success(`${p.name} removed`);
      return;
    }
    const net = await NetInfo.fetch().catch(() => null);
    if (prefs.gifWifiOnly && net?.type === 'cellular') {
      Dialog.alert('Wi-Fi only is on', `Download ${p.name} on mobile data anyway?`, [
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
      <NavHeader title="Sticker Store" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 14, marginBottom: 10, paddingHorizontal: 12, height: 44, borderRadius: 12, backgroundColor: c.cardBg, gap: 8 }}>
          <Search size={18} color={c.textSecondary} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search packs" placeholderTextColor={c.placeholder} accessibilityLabel="Search sticker packs" style={{ flex: 1, fontSize: 15, color: c.textPrimary, paddingVertical: 0 }} />
        </View>
        {packs.length === 0 ? (
          <EmptyState title="Sticker packs are not available yet" body="Stickers and emoji in the chat keep working as usual." />
        ) : list.length === 0 ? (
          <EmptyState title="No packs found" body="Try another word." />
        ) : (
          <View style={{ gap: 12, paddingHorizontal: 14 }}>
            {list.map(p => {
              const got = installed.has(p.id);
              const name = packName(p, bn);
              return (
                <View key={p.id} style={{ borderRadius: 24, padding: 14, gap: 8, backgroundColor: c.cardBg }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.textPrimary, fontSize: 17, fontWeight: '800', letterSpacing: -0.2 }}>{name}</Text>
                      <Text style={{ color: c.textSecondary, fontSize: 13 }}>{`${p.stickers.length} ${p.stickers.length === 1 ? 'sticker' : 'stickers'}`}</Text>
                    </View>
                    <Press scale={0.94} feel="light" onPress={() => void get(p)} accessibilityRole="button" accessibilityLabel={got ? `${name}, added. Tap to remove` : `Add ${name}`} style={{ minHeight: 40, minWidth: 84, paddingHorizontal: 16, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: got ? c.surface2 : c.textPrimary }}>
                      <Text style={{ color: got ? c.textPrimary : c.cardBg, fontWeight: '700', fontSize: 14 }}>{got ? 'Added' : 'Add'}</Text>
                    </Press>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 8, gap: 2 }}>
                    {p.stickers.map((g, i) => <StickerView key={g} text={g} size={84} animate={prefs.animateStickers && i < 4} delay={i * 120} />)}
                  </ScrollView>
                </View>
              );
            })}
          </View>
        )}
        <Group style={{ marginTop: 12 }}>
          <Row first title="Download on Wi-Fi Only" subtitle="Saves mobile data" toggle={{ value: prefs.gifWifiOnly, onChange: v => patch({ gifWifiOnly: v }) }} />
          <Row title="Animate Stickers Automatically" subtitle="Off shows them still until you tap" toggle={{ value: prefs.animateStickers, onChange: v => patch({ animateStickers: v }) }} />
        </Group>
      </ScrollView>
    </View>
  );
}

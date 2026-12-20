import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Check, Megaphone, Plus } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, EmptyState, Group, IconButton, NavHeader, Row } from '../ui';
import { getAdCampaigns, getAdResults, setAdCampaignStatus, type AdResults, type Campaign } from '../services/v2/ads';
import CampaignResults from '../components/ads/CampaignResults';
import CampaignWizard from '../components/ads/CampaignWizard';

const STATUS: Record<Campaign['status'], string> = { IN_REVIEW: 'In review', ACTIVE: 'Live', PAUSED: 'Paused', ENDED: 'Ended' };

/** Seller side: your click-to-chat ads, results for one, and the 5-step create flow. */
export default function ShopCampaignsScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const [list, setList] = useState<Campaign[] | null>(null);
  const [sel, setSel] = useState<Campaign | null>(null);
  const [results, setResults] = useState<AdResults | null>(null);
  const [mode, setMode] = useState<'list' | 'new' | 'done'>('list');
  const load = useCallback(() => getAdCampaigns().then(setList), []);
  useEffect(() => {
    load();
  }, [load]);

  const open = (cp: Campaign) => {
    setSel(cp);
    setResults(null);
    getAdResults(cp.id).then(setResults);
  };
  const toggle = async () => {
    if (!sel) return;
    const next = sel.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED';
    if ((await setAdCampaignStatus(sel.id, next)).ok) {
      setSel({ ...sel, status: next });
      load();
    }
  };

  if (mode === 'new') return <CampaignWizard onClose={() => setMode('list')} onDone={() => { load(); setMode('done'); }} />;
  if (mode === 'done') {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title="Ad submitted" />
        <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 64 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}><Check size={36} color="#fff" /></View>
        <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: '800', textAlign: 'center', color: c.textPrimary, marginTop: 16 }}>In review</Text>
        <Text style={{ textAlign: 'center', color: c.textSecondary, marginVertical: 10, fontSize: 15, lineHeight: 21 }}>It is in review, not live yet. We’ll tell you when it’s approved and live. You pay only for budget used.</Text>
        <Button title="See your ads" onPress={() => setMode('list')} />
        <Button title="Done" variant="plain" onPress={() => nav.goBack()} />
        </View>
      </View>
    );
  }
  if (sel) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title={sel.name} onBack={() => { setSel(null); load(); }} />
        <ScrollView><CampaignResults campaign={sel} results={results} onToggle={toggle} /></ScrollView>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Your ads" onBack={() => nav.goBack()} right={<IconButton label="New chat ad" icon={<Plus size={22} color={c.textPrimary} />} onPress={() => setMode('new')} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {list && list.length === 0 ? (
          <EmptyState icon={<Megaphone size={32} color={c.textSecondary} />} title="No ads yet" body="A click-to-chat ad shows your products. People tap, then chat with you." action={<Button title="New chat ad" onPress={() => setMode('new')} />} />
        ) : (
          <Group>
            {(list ?? []).map((cp, i) => <Row key={cp.id} first={i === 0} title={cp.name} subtitle={`${STATUS[cp.status]} · ৳ ${cp.spendBdt} of ৳ ${cp.budgetBdt}`} onPress={() => open(cp)} />)}
          </Group>
        )}
      </ScrollView>
    </View>
  );
}

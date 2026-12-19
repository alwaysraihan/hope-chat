import React, { useEffect, useState } from 'react';
import { StepBar } from '../privacy/parts';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Text, TextInput, View } from 'react-native';
import { Check, ShieldCheck } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Chip, Group, NavHeader, Row, SectionLabel } from '../../ui';
import { createAdCampaign, getShopProducts, type ShopProduct } from '../../services/v2/ads';

const AGES = ['18–24', '25–34', '35–44', '45+'];
const BUDGETS = [200, 500, 1000];
const MAX_GREETING = 200;
const NEXT_TITLES = ['Next: greeting', 'Next: audience', 'Next: budget', 'Review ad'];
const STEP_TITLES = ['Pick products', 'Greeting message', 'Audience', 'Budget & schedule', 'Review'];

/** Five steps of the shop's new click-to-chat ad. The total is shown before anything is charged. */
export default function CampaignWizard({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const c = useColors();
  const [step, setStep] = useState(1);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [greeting, setGreeting] = useState('');
  const [replies, setReplies] = useState<string[]>(['Price koto?', 'Delivery ache?']);
  const [ages, setAges] = useState<string[]>(['25–34']);
  const [budget, setBudget] = useState(500);
  const [days, setDays] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    getShopProducts().then(setProducts);
  }, []);

  const toggle = (list: string[], v: string, set: (l: string[]) => void, max = 99) =>
    set(list.includes(v) ? list.filter(x => x !== v) : list.length < max ? [...list, v] : list);
  const canNext = step === 1 ? picked.length > 0 : step === 2 ? greeting.trim().length > 0 : step === 3 ? ages.length > 0 : true;

  const submit = async () => {
    setBusy(true);
    setError('');
    const names = products.filter(p => picked.includes(p.id)).map(p => p.name);
    const r = await createAdCampaign({ ageGroups: ages, productNames: names, greeting: greeting.trim(), quickReplies: replies, totalBudgetBdt: budget, days });
    setBusy(false);
    if (r.ok) onDone();
    else setError('Creating ads is not available yet. Nothing was charged.');
  };

  const label = { fontSize: 15, color: c.textPrimary, marginHorizontal: 20, marginBottom: 10 } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={STEP_TITLES[step - 1]} onBack={step === 1 ? onClose : () => setStep(step - 1)} />
      <StepBar step={step} total={5} label={STEP_TITLES[step - 1]} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {step === 1 ? (
          <>
            <Text style={label}>Which products should this ad show? Pick up to three.</Text>
            {products.length === 0 ? <Text style={[label, { color: c.textSecondary }]}>Your shop products are not available yet.</Text> : null}
            <Group>
              {products.map((p, i) => (
                <Row key={p.id} first={i === 0} title={p.name} subtitle={`৳ ${p.priceBdt}`} chevron={false} onPress={() => toggle(picked, p.id, setPicked, 3)}
                  right={<View accessibilityRole="checkbox" accessibilityState={{ checked: picked.includes(p.id) }} accessibilityLabel={`Select ${p.name}`} style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: c.textPrimary, backgroundColor: picked.includes(p.id) ? c.textPrimary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{picked.includes(p.id) ? <Check size={14} color={c.white} /> : null}</View>} />
              ))}
            </Group>
            <Text style={{ fontSize: 13, color: c.textSecondary, margin: 20 }}>{picked.length} of 3 selected</Text>
          </>
        ) : null}
        {step === 2 ? (
          <>
            <Text style={label}>Write the first message customers get.</Text>
            <TextInput value={greeting} onChangeText={t => setGreeting(t.slice(0, MAX_GREETING))} multiline accessibilityLabel="Greeting" placeholder="Assalamu alaikum! Ki lagbe bolun." placeholderTextColor={c.placeholder} style={{ marginHorizontal: 14, minHeight: 96, borderRadius: 14, backgroundColor: c.cardBg, color: c.textPrimary, padding: 14, fontSize: 15.5, textAlignVertical: 'top' }} />
            <Text style={{ fontSize: 12.5, color: c.textSecondary, margin: 20, marginTop: 8 }}>{`${greeting.length} of ${MAX_GREETING} characters. Don't promise prices or delivery you can't keep.`}</Text>
            <SectionLabel>Quick replies</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 }}>
              {['Price koto?', 'Delivery ache?', 'Order korte chai'].map(t => <Chip key={t} label={t} active={replies.includes(t)} onPress={() => toggle(replies, t, setReplies)} />)}
            </View>
            <SectionLabel>Preview</SectionLabel>
            <View style={{ marginHorizontal: 14, borderRadius: 18, backgroundColor: c.cardBg, padding: 12, gap: 6 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.textSecondary }}>Sponsored</Text>
              <Text style={{ fontSize: 15, color: c.textPrimary }}>{greeting || 'Your greeting appears here.'}</Text>
            </View>
          </>
        ) : null}
        {step === 3 ? (
          <>
            <SectionLabel>Age</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 }}>
              {AGES.map(a => <Chip key={a} label={a} active={ages.includes(a)} onPress={() => toggle(ages, a, setAges)} />)}
            </View>
            <View style={{ flexDirection: 'row', gap: 10, margin: 14, padding: 14, borderRadius: 16, backgroundColor: c.cardBg }}>
              <ShieldCheck size={20} color={c.textPrimary} />
              <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }}>You can't target by health, religion, politics or sexuality, or by anyone's messages. There are no contact lists. Place and reach estimates are not available yet.</Text>
            </View>
          </>
        ) : null}
        {step === 4 ? (
          <>
            <Text style={{ fontSize: 40, fontWeight: '800', textAlign: 'center', color: c.textPrimary, marginTop: 8 }}>{`৳ ${budget}`}</Text>
            <Text style={{ textAlign: 'center', color: c.textSecondary, marginTop: 4, marginBottom: 14 }}>{`total for ${days} days · ৳ ${Math.round(budget / days)} a day`}</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>{BUDGETS.map(b => <Chip key={b} label={`৳ ${b}`} active={budget === b} onPress={() => setBudget(b)} />)}</View>
            <SectionLabel>Days</SectionLabel>
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>{[3, 5, 7].map(d => <Chip key={d} label={`${d} days`} active={days === d} onPress={() => setDays(d)} />)}</View>
            <Text style={{ fontSize: 13.5, color: c.textSecondary, margin: 20 }}>You pay only for budget used. Pause or stop any time. Results are an estimate, not a promise.</Text>
          </>
        ) : null}
        {step === 5 ? (
          <>
            <Group>
              <Row first title="Products" value={`${picked.length} selected`} chevron={false} />
              <Row title="Audience" value={ages.join(', ')} chevron={false} />
              <Row title="Budget" value={`৳ ${budget} · ${days} days`} chevron={false} />
            </Group>
            <Text style={{ fontSize: 13.5, color: c.textSecondary, margin: 20 }}>{`Ads are reviewed before they go live. Every ad shows “Sponsored”, and people can hide it. You will pay up to ৳ ${budget}.`}</Text>
            {error ? <Text accessibilityLiveRegion="polite" style={{ color: c.error, marginHorizontal: 20, marginBottom: 12 }}>{error}</Text> : null}
          </>
        ) : null}
      </KeyboardAwareScrollView>
      <View style={{ padding: 16, paddingBottom: 28, backgroundColor: c.background }}>
        {step < 5 ? <Button title={NEXT_TITLES[step - 1]} disabled={!canNext} onPress={() => setStep(step + 1)} /> : <Button title={`Pay ৳ ${budget} and publish`} loading={busy} onPress={submit} />}
      </View>
    </View>
  );
}

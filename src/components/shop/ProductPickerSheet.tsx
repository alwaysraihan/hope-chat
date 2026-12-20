import React, { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Check, ShoppingBag } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Chip, EmptyState, type } from '../../ui';
import type { ShopProduct } from '../../services/v2/shopChat';
import { ShopSheet, Thumb, tk } from './shared';

/** shspicker + shssend: tick several, choose cards or carousel, optional message, send. */
export default function ProductPickerSheet({ visible, products, onSend, onClose, onConnect }: {
  visible: boolean; products: ShopProduct[]; onClose: () => void; onConnect?: () => void;
  onSend: (picked: ShopProduct[], format: 'cards' | 'carousel', message: string) => void;
}) {
  const c = useColors();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [step, setStep] = useState<'pick' | 'send'>('pick');
  const [format, setFormat] = useState<'cards' | 'carousel'>('cards');
  const [msg, setMsg] = useState('');
  const shown = useMemo(() => products.filter(p => p.title.toLowerCase().includes(q.trim().toLowerCase())), [products, q]);
  const picked = products.filter(p => sel.includes(p.id));
  const close = () => { setStep('pick'); onClose(); };
  const toggle = (p: ShopProduct) => p.stock > 0 && setSel(s => (s.includes(p.id) ? s.filter(x => x !== p.id) : [...s, p.id]));
  const empty = products.length === 0;
  return (
    <ShopSheet visible={visible} onClose={close} title={step === 'pick' ? 'Send products' : `Send ${picked.length} product${picked.length === 1 ? '' : 's'}`}
      footer={empty ? undefined : step === 'pick'
        ? <Button title={picked.length ? `Next · ${picked.length} selected` : 'Select products'} disabled={!picked.length} onPress={() => { setFormat(picked.length >= 3 ? 'carousel' : 'cards'); setStep('send'); }} />
        : <><Button title="Send" onPress={() => { onSend(picked, format, msg.trim()); setSel([]); setMsg(''); close(); }} /><Button variant="plain" title="Back" onPress={() => setStep('pick')} /></>}>
      {empty ? (
        <EmptyState icon={<ShoppingBag size={36} color={c.textPrimary} />} title="No products to show" body="Link your Hoppi shop with your Hopenity sign-in and your products appear here. Chatting still works." action={onConnect ? <Button title="Connect Hoppi shop" onPress={onConnect} /> : undefined} />
      ) : step === 'pick' ? (
        <>
          <TextInput value={q} onChangeText={setQ} placeholder={`Search ${products.length} products`} placeholderTextColor={c.placeholder} accessibilityLabel="Search products"
            style={{ minHeight: 44, borderRadius: 12, backgroundColor: c.surface2, paddingHorizontal: 12, color: c.textPrimary, marginBottom: 8 }} />
          {shown.map(p => {
            const on = sel.includes(p.id); const out = p.stock <= 0;
            return (
              <Pressable key={p.id} onPress={() => toggle(p)} disabled={out} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: out }}
                accessibilityLabel={`${p.title}, ${tk(p.priceBdt)}${out ? ', sold out, cannot be selected' : ''}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, opacity: out ? 0.5 : 1 }}>
                <Thumb uri={p.imageUrl} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>{p.title}</Text>
                  <Text style={[type.caption, { color: c.textSecondary }]}>{tk(p.priceBdt)} · {out ? 'Out of stock, can’t send' : p.stock <= 5 ? `Low: ${p.stock} left` : `${p.stock} in stock`}</Text>
                </View>
                <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? c.primaryStrong : c.textTertiary, backgroundColor: on ? c.primaryStrong : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Check size={14} color="#fff" /> : null}
                </View>
              </Pressable>
            );
          })}
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <Chip label="Cards" active={format === 'cards'} onPress={() => setFormat('cards')} />
            <Chip label="Carousel" active={format === 'carousel'} onPress={() => setFormat('carousel')} />
          </View>
          <Text style={[type.sub, { color: c.textSecondary }]}>{format === 'cards' ? 'Each product is its own card. Best for one or two.' : 'One swipeable row. Best for three or more.'}</Text>
          {picked.map(p => <Text key={p.id} style={[type.body, { color: c.textPrimary, marginTop: 6 }]}>{p.title}, {tk(p.priceBdt)}</Text>)}
          <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 14 }]}>Message (optional)</Text>
          <TextInput value={msg} onChangeText={setMsg} placeholder="Sent with the products" placeholderTextColor={c.placeholder} accessibilityLabel="Message"
            style={{ minHeight: 44, borderRadius: 12, backgroundColor: c.surface2, paddingHorizontal: 12, color: c.textPrimary, marginTop: 6 }} />
        </>
      )}
    </ShopSheet>
  );
}

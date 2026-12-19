import React, { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { AlertCircle, Check } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Chip, type } from '../../ui';
import { DAY_MS, offerItemError, offerTotals, type OfferItem, type ShopOffer, type ShopProduct } from '../../services/v2/shopChat';
import { ShopSheet, Stepper, tk, Thumb } from './shared';

/** shsoffer / shsoffererror. Quantity over stock is caught on the field; the button says why it is disabled. */
export default function OfferBuilderSheet({ visible, products, onCreate, onClose }: {
  visible: boolean; products: ShopProduct[]; onClose: () => void; onCreate: (items: OfferItem[], bundleBdt: number | undefined, expiresAt: number) => void;
}) {
  const c = useColors();
  const [items, setItems] = useState<Record<string, { qty: number; price: string }>>({});
  const [bundle, setBundle] = useState('');
  const [days, setDays] = useState(3);
  const rows: OfferItem[] = useMemo(() => products.filter(p => items[p.id]).map(p => ({
    productId: p.id, title: p.title, qty: items[p.id].qty, offerUnitBdt: Number(items[p.id].price) || 0, regularUnitBdt: p.priceBdt, stock: p.stock,
  })), [products, items]);
  const bundleBdt = bundle.trim() ? Number(bundle) : undefined;
  const preview: ShopOffer = { id: 'preview', items: rows, bundleBdt, expiresAt: Date.now() + days * DAY_MS };
  const t = offerTotals(preview);
  const errs = rows.map(r => offerItemError(r));
  const priceBad = rows.some(r => !(r.offerUnitBdt > 0)) && bundleBdt == null;
  const reason = !rows.length ? 'Pick at least one product.' : errs.find(Boolean) ?? (priceBad ? 'Set a price for every product, or one bundle price.' : null);
  const field = { minHeight: 44, borderRadius: 12, backgroundColor: c.surface2, paddingHorizontal: 12, color: c.textPrimary } as const;
  return (
    <ShopSheet visible={visible} title="Custom offer" onClose={onClose}
      footer={<>
        {reason ? <Text style={[type.caption, { color: c.textSecondary }]} accessibilityLiveRegion="polite">{reason}</Text> : null}
        <Button title={`Send offer, ${tk(t.total)}`} disabled={!!reason} onPress={() => { onCreate(rows, bundleBdt, preview.expiresAt); onClose(); }} />
      </>}>
      {products.map(p => {
        const on = !!items[p.id]; const idx = rows.findIndex(r => r.productId === p.id); const err = idx >= 0 ? errs[idx] : null;
        return (
          <View key={p.id} style={{ paddingVertical: 8, gap: 8 }}>
            <Pressable disabled={!p.stock} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !p.stock }} accessibilityLabel={`${p.title}, ${tk(p.priceBdt)}, ${p.stock ? `${p.stock} in stock` : 'out of stock'}`}
              onPress={() => setItems(s => { const n = { ...s }; if (n[p.id]) delete n[p.id]; else n[p.id] = { qty: 1, price: String(p.priceBdt) }; return n; })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, opacity: p.stock ? 1 : 0.5 }}>
              <Thumb uri={p.imageUrl} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>{p.title}</Text>
                <Text style={[type.caption, { color: c.textSecondary }]}>Normal price {tk(p.priceBdt)} · {p.stock ? `${p.stock} in stock` : 'Out of stock'}</Text>
              </View>
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 0 : 1.5, borderColor: c.textTertiary, backgroundColor: on ? c.primaryStrong : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Check size={15} color="#fff" /> : null}</View>
            </Pressable>
            {on ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <TextInput keyboardType="number-pad" value={items[p.id].price} accessibilityLabel={`Special price for ${p.title}`} placeholder="Price"
                  onChangeText={v => setItems(s => ({ ...s, [p.id]: { ...s[p.id], price: v.replace(/\D/g, '') } }))} style={[field, { width: 110 }]} />
                <Stepper label={p.title} value={items[p.id].qty} min={1} max={999} onChange={v => setItems(s => ({ ...s, [p.id]: { ...s[p.id], qty: v } }))} />
              </View>
            ) : null}
            {err ? <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><AlertCircle size={16} color={c.error} /><Text style={[type.caption, { color: c.error, flex: 1 }]}>{err}</Text></View> : null}
          </View>
        );
      })}
      <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 8 }]}>Bundle price (optional)</Text>
      <TextInput keyboardType="number-pad" value={bundle} onChangeText={v => setBundle(v.replace(/\D/g, ''))} placeholder="One price for everything" placeholderTextColor={c.placeholder} accessibilityLabel="Bundle price" style={[field, { marginTop: 6 }]} />
      <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 14, marginBottom: 6 }]}>Offer ends</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>{[1, 3, 7].map(d => <Chip key={d} label={d === 1 ? 'In 24 hours' : `In ${d} days`} active={days === d} onPress={() => setDays(d)} />)}</View>
      {rows.length && !reason ? (
        <View style={{ backgroundColor: c.surface2, borderRadius: 16, padding: 12, marginTop: 14, gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[type.sub, { color: c.textSecondary }]}>Normal price</Text><Text style={[type.sub, { color: c.textSecondary, textDecorationLine: 'line-through' }]}>{tk(t.regular)}</Text></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '800', color: c.textPrimary }}>Offer total</Text><Text style={{ fontWeight: '800', fontSize: 18, color: c.textPrimary }}>{tk(t.total)}</Text></View>
          {t.saving > 0 ? <Text style={[type.sub, { color: c.success }]}>The customer saves {tk(t.saving)}</Text> : null}
        </View>
      ) : (
        <Text style={[type.caption, { color: c.textSecondary, marginTop: 14 }]}>Fix the quantity or price to see the total.</Text>
      )}
      <Text style={[type.sub, { color: c.textSecondary, marginTop: 10 }]}>Nothing is added to their cart until they tap the offer.</Text>
    </ShopSheet>
  );
}

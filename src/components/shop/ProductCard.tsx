import React from 'react';
import { Text, View } from 'react-native';
import { Phone, Check, BellRing } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Pill, radius, type } from '../../ui';
import { Dialog } from '../AppDialog';
import { checkCard, type ShopProduct } from '../../services/v2/shopChat';
import { TextLink, Thumb, tk } from './shared';

type Props = {
  product: ShopProduct; // live data
  /** Price the card was sent with; when different from live, both prices show (shcprice). */
  sentPriceBdt?: number;
  inCart: boolean;
  notifyOn?: boolean;
  width?: number;
  onAdd: (p: ShopProduct) => void;
  onNotify?: (p: ShopProduct, on: boolean) => void;
  onCall?: (p: ShopProduct) => void;
  onAskShop?: (p: ShopProduct) => void;
  onViewCart?: () => void;
};

/** shcthread / shcadded / shcoos / shcprice. Dimmed AND labelled when sold out. */
export default function ProductCard({ product: p, sentPriceBdt, inCart, notifyOn, width, onAdd, onNotify, onCall, onAskShop, onViewCart }: Props) {
  const c = useColors();
  const status = checkCard(sentPriceBdt ?? p.priceBdt, p);
  const out = status === 'out';
  const add = () => {
    if (status === 'changed') {
      Dialog.alert('Price changed', `This card showed ${tk(sentPriceBdt!)}. It is now ${tk(p.priceBdt)}.`, [
        { text: 'Ask the shop', onPress: () => onAskShop?.(p) },
        { text: `Add at ${tk(p.priceBdt)}`, onPress: () => onAdd(p) },
      ]);
    } else onAdd(p);
  };
  return (
    <View style={{ width: width ?? 262, borderRadius: radius.card, backgroundColor: c.cardBg, padding: 12, gap: 10 }} accessibilityLabel={`${p.title}, ${tk(p.priceBdt)}${out ? ', sold out' : ''}`}>
      <View style={{ flexDirection: 'row', gap: 12, opacity: out ? 0.55 : 1 }}>
        <Thumb uri={p.imageUrl} size={72} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[type.caption, { color: c.textSecondary }]} numberOfLines={1}>{p.shopName}</Text>
          <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={2}>{p.title}</Text>
          {p.variants?.length ? <Text style={[type.caption, { color: c.textSecondary }]} numberOfLines={1}>{p.variants[0]}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: c.textPrimary }}>{tk(p.priceBdt)}</Text>
            {status === 'changed' ? <Text style={[type.caption, { color: c.textSecondary, textDecorationLine: 'line-through' }]}>{tk(sentPriceBdt!)} when sent</Text> : null}
          </View>
          {out ? <Pill label="Sold out" tone="danger" /> : status === 'changed' ? <Pill label="Price changed" tone="warn" /> : p.stock <= 5 ? <Pill label={`In stock · ${p.stock} left`} tone="warn" /> : <Pill label="In stock" tone="ok" />}
        </View>
      </View>
      {out ? (
        <Button size="md" variant="secondary" title={notifyOn ? 'We will tell you here' : 'Tell me when it’s back'} icon={<BellRing size={16} color={c.textPrimary} />} onPress={() => onNotify?.(p, !notifyOn)} />
      ) : inCart ? (
        <Button size="md" variant="secondary" onPress={onViewCart} disabled={!onViewCart} title="In your cart · View" icon={<Check size={16} color={c.textPrimary} />} />
      ) : (
        <Button size="md" title="Add to cart" onPress={add} />
      )}
      {onCall ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Phone size={14} color={c.primaryStrong} /><TextLink label="Call about this product" onPress={() => onCall(p)} /></View> : null}
    </View>
  );
}

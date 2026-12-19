import React from 'react';
import { Image, Text, View } from 'react-native';
import { Phone, Check, BellRing, Package, ShoppingCart, X } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, radius, type } from '../../ui';
import { Dialog } from '../AppDialog';
import { checkCard, type ShopProduct } from '../../services/v2/shopChat';
import { TextLink, tk } from './shared';

type Props = {
  product: ShopProduct; // live data
  /** Price the card was sent with; when different from live, both prices show (shcprice). */
  sentPriceBdt?: number;
  inCart: boolean;
  notifyOn?: boolean;
  width?: number;
  /** The seller's own copy: what was sent, without the customer's buttons. */
  readOnly?: boolean;
  onAdd: (p: ShopProduct) => void;
  onNotify?: (p: ShopProduct, on: boolean) => void;
  onCall?: (p: ShopProduct) => void;
  onAskShop?: (p: ShopProduct) => void;
  onViewCart?: () => void;
};

/** shcthread / shcadded / shcoos / shcprice. Dimmed AND labelled when sold out. */
export default function ProductCard({ product: p, sentPriceBdt, inCart, notifyOn, width, readOnly, onAdd, onNotify, onCall, onAskShop, onViewCart }: Props) {
  const c = useColors();
  const status = checkCard(sentPriceBdt ?? p.priceBdt, p);
  const out = status === 'out';
  const add = () => {
    if (status === 'changed') {
      Dialog.alert('Price changed', `This card showed ${tk(sentPriceBdt!)}. It is now ${tk(p.priceBdt)}.`, [
        { text: `Add at ${tk(p.priceBdt)}`, onPress: () => onAdd(p) },
        ...(onAskShop ? [{ text: 'Ask the shop about the price', onPress: () => onAskShop(p) }] : []),
        { text: 'Not now', style: 'cancel' as const },
      ]);
    } else onAdd(p);
  };
  return (
    <View style={{ width: width ?? 262, borderRadius: radius.card, backgroundColor: c.cardBg, borderWidth: 1, borderColor: c.hairline, overflow: 'hidden' }} accessibilityLabel={`${p.title}, ${tk(p.priceBdt)}${out ? ', sold out' : ''}`}>
      <View style={{ height: width ? 96 : 132, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
        {p.imageUrl ? <Image source={{ uri: p.imageUrl }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: '100%', height: '100%', opacity: out ? 0.45 : 1 }} /> : <Package size={40} color={c.textTertiary} />}
        {out || !width ? (
          <View style={{ position: 'absolute', left: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: c.cardBg }}>
            {out ? <X size={13} color={c.textPrimary} /> : <Check size={13} color={c.success} />}
            <Text style={{ fontSize: 12, fontWeight: '700', color: c.textPrimary }}>{out ? 'Sold out' : p.stock <= 10 ? `In stock · ${p.stock} left` : 'In stock'}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ padding: 12, gap: 3 }}>
        {!width ? <Text style={[type.caption, { color: c.textSecondary }]} numberOfLines={1}>{p.shopName}</Text> : null}
        <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>{p.title}</Text>
        {p.variants?.length ? <Text style={[type.caption, { color: c.textSecondary }]} numberOfLines={1}>{p.variants[0]}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2, marginBottom: 8 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: c.textPrimary }}>{tk(p.priceBdt)}</Text>
          {status === 'changed' ? <Text style={[type.caption, { color: c.textSecondary, textDecorationLine: 'line-through' }]}>{tk(sentPriceBdt!)} when sent</Text> : null}
        </View>
      {readOnly ? null : out ? (
        <Button size="md" variant="secondary" title={notifyOn ? 'We will tell you here' : 'Tell me when it’s back'} icon={<BellRing size={16} color={c.textPrimary} />} onPress={() => onNotify?.(p, !notifyOn)} />
      ) : inCart ? (
        <Button size="md" variant="secondary" onPress={onViewCart} disabled={!onViewCart} title={width ? 'In cart' : 'In your cart · View'} icon={<Check size={16} color={c.textPrimary} />} />
      ) : (
        <Button size="md" title={width ? 'Add' : 'Add to cart'} icon={<ShoppingCart size={16} color="#fff" />} onPress={add} />
      )}
      {onCall && !readOnly ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Phone size={14} color={c.primaryStrong} /><TextLink label="Call about this product" onPress={() => onCall(p)} /></View> : null}
      </View>
    </View>
  );
}

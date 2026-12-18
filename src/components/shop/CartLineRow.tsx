import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Store, Trash2 } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Pill, type } from '../../ui';
import { lineTotal, unitPrice, type CartLine } from '../../services/v2/shopChat';
import { Stepper, Thumb, tk } from './shared';

/** One cart line: variant + quantity in place, a clear Remove, "Added by" label with icon and words. */
export default function CartLineRow({ line, onQty, onRemove }: { line: CartLine; onQty: (q: number) => void; onRemove: () => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 10 }}>
      <Thumb uri={line.product.imageUrl} size={64} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={2}>{line.product.title}</Text>
        {line.variant ? <Text style={[type.caption, { color: c.textSecondary }]}>{line.variant}</Text> : null}
        {line.addedBy === 'seller' ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Store size={13} color={c.textSecondary} /><Text style={[type.caption, { color: c.textSecondary }]}>Added by {line.product.shopName}</Text></View> : null}
        {line.offerPriceBdt != null ? <Pill label={`Offer price ${tk(unitPrice(line))} each`} tone="ok" /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Stepper label={line.product.title} value={line.qty} min={1} max={line.product.stock || 1} onChange={onQty} />
          <Text style={{ fontWeight: '800', color: c.textPrimary }}>{tk(lineTotal(line))}</Text>
        </View>
      </View>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${line.product.title}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Trash2 size={20} color={c.error} />
      </Pressable>
    </View>
  );
}

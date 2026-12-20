import React from 'react';
import { Text } from 'react-native';
import { Phone, Calendar } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, type } from '../../ui';
import type { ShopProduct } from '../../services/v2/shopChat';
import { ShopSheet, tk } from './shared';

/** shcccall: Call now or Book a time are equal options; the product stays attached. Wiring to LiveKit/booking is the lead's. */
export default function CallAboutSheet({ visible, product, shopName, onCallNow, onBook, onClose }: { visible: boolean; product: ShopProduct | null; shopName: string; onCallNow: (p: ShopProduct) => void; onBook: (p: ShopProduct) => void; onClose: () => void }) {
  const c = useColors();
  if (!product) return null;
  return (
    <ShopSheet visible={visible} title={`Call ${shopName}`} onClose={onClose}
      footer={<><Button title="Call now" icon={<Phone size={18} color="#fff" />} onPress={() => { onClose(); onCallNow(product); }} />
        <Button variant="secondary" title="Book a time" icon={<Calendar size={18} color={c.textPrimary} />} onPress={() => { onClose(); onBook(product); }} /></>}>
      <Text style={[type.caption, { color: c.textSecondary }]}>Attached to the call</Text>
      <Text style={[type.rowTitle, { color: c.textPrimary }]}>{product.title} · {tk(product.priceBdt)}</Text>
      <Text style={[type.sub, { color: c.textSecondary, marginTop: 6 }]}>The shop sees the product before they pick up. There is no charge for a call.</Text>
    </ShopSheet>
  );
}

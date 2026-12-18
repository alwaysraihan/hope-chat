import React from 'react';
import { Text, View } from 'react-native';
import { Check, Lock, X } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, type } from '../../ui';
import { ShopSheet } from './shared';

/** shcconsent: safest choice (only this order) is the one main button. No timer. */
export default function CartAccessConsentSheet({ visible, shopName, onChoose, onClose }: { visible: boolean; shopName: string; onChoose: (c: 'order' | 'always' | 'no') => void; onClose: () => void }) {
  const c = useColors();
  const li = (icon: React.ReactNode, t: string) => (
    <View key={t} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 36 }}>
      {icon}
      <Text style={[type.body, { color: c.textPrimary, flex: 1 }]}>{t}</Text>
    </View>
  );
  return (
    <ShopSheet visible={visible} title={`Let ${shopName} help with your cart?`} onClose={onClose}
      footer={<>
        <Button title="Allow for this order" onPress={() => onChoose('order')} />
        <Button variant="secondary" title="Allow until I turn it off" onPress={() => onChoose('always')} />
        <Button variant="plain" title="Not now" onPress={() => onChoose('no')} />
      </>}>
      {li(<Check size={18} color={c.success} />, 'They can add and remove items from their own shop.')}
      {li(<X size={18} color={c.error} />, 'They can’t see other shops, your address or payment, or place an order.')}
      {li(<Lock size={18} color={c.textSecondary} />, 'You can stop any time from your cart.')}
    </ShopSheet>
  );
}

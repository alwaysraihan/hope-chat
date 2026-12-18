import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Chip, type } from '../../ui';
import type { ShopOrder } from '../../services/v2/shopChat';
import { ShopSheet, tk } from './shared';

const COURIERS = ['Pathao', 'Steadfast', 'RedX', 'Other'];

/** shsship: courier, tracking number and what the customer will receive. */
export function ShipSheet({ order, onShip, onClose }: { order: ShopOrder | null; onShip: (courier: string, trackingNo: string) => void; onClose: () => void }) {
  const c = useColors();
  const [courier, setCourier] = useState(COURIERS[0]);
  const [no, setNo] = useState('');
  if (!order) return null;
  return (
    <ShopSheet visible title="Ship with tracking" onClose={onClose} footer={<Button title={`Ship and tell ${order.customerName.split(' ')[0]}`} disabled={!no.trim()} onPress={() => { onShip(courier, no.trim()); setNo(''); }} />}>
      <Text style={[type.sectionLabel, { color: c.textSecondary, marginBottom: 6 }]}>Courier</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{COURIERS.map(x => <Chip key={x} label={x} active={courier === x} onPress={() => setCourier(x)} />)}</View>
      <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 14 }]}>Tracking number</Text>
      <TextInput value={no} onChangeText={setNo} placeholder="Letters and numbers, as printed on the parcel slip" placeholderTextColor={c.placeholder} accessibilityLabel="Tracking number" autoCapitalize="characters"
        style={{ minHeight: 44, borderRadius: 12, backgroundColor: c.surface2, paddingHorizontal: 12, color: c.textPrimary, marginTop: 6 }} />
      <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 14 }]}>{`${order.customerName.split(' ')[0]} will get`}</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: 16, padding: 12, marginTop: 6, gap: 2 }}>
        <Text style={[type.rowTitle, { color: c.textPrimary }]}>Shipped · {courier}</Text>
        <Text style={[type.sub, { color: c.textSecondary }]}>Order #{order.id} · Tracking {no || 'number'}</Text>
      </View>
    </ShopSheet>
  );
}

/** shsrefund: the one step that cannot be undone; the button repeats the amount. */
export function RefundSheet({ order, onRefund, onClose }: { order: ShopOrder | null; onRefund: (amount: number) => void; onClose: () => void }) {
  const c = useColors();
  const [amt, setAmt] = useState('');
  if (!order) return null;
  const n = Number(amt || order.totalBdt);
  const bad = !(n > 0) || n > order.totalBdt;
  return (
    <ShopSheet visible title={`Refund ${order.customerName}`} onClose={onClose} footer={<><Button variant="danger" disabled={bad} title={`Refund ${tk(n || 0)}`} onPress={() => onRefund(n)} /><Button variant="plain" title="Keep order" onPress={onClose} /></>}>
      <TextInput keyboardType="number-pad" value={amt} onChangeText={v => setAmt(v.replace(/\D/g, ''))} placeholder={`${order.totalBdt}`} placeholderTextColor={c.placeholder} accessibilityLabel="Refund amount"
        style={{ minHeight: 44, borderRadius: 12, backgroundColor: c.surface2, paddingHorizontal: 12, color: c.textPrimary }} />
      {bad ? <Text style={[type.caption, { color: c.error, marginTop: 6 }]}>Enter an amount up to {tk(order.totalBdt)}, the amount paid.</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 12 }}>
        <AlertTriangle size={18} color={c.error} />
        <Text style={[type.sub, { color: c.textPrimary, flex: 1 }]}>Refunds can’t be undone. {order.customerName.split(' ')[0]} gets a card in the chat. The money goes back the way they paid.</Text>
      </View>
    </ShopSheet>
  );
}

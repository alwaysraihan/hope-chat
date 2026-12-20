/**
 * HopeChat 2.0 shccheckout / shcpaybkash / shcpayfail / shcplaced: one page (where, how fast,
 * how to pay, summary), then payment-failed and order-placed states.
 * Route `ShopCheckout` params: { shopId: string }. No payment credentials are ever entered here.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Banknote, Check, CreditCard, Truck, Wallet, X } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Card, Group, NavHeader, Row, SectionLabel, type } from '../ui';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { tk } from '../components/shop/shared';
import {
  COD_ENABLED, DISTRICT_DELIVERY_ENABLED, deliveryFeeBdt, fetchWalletBalanceBdt, orderTotal, payMethods, placeOrder, subtotal, useShopStore,
  type PayMethod, type PlaceResult,
} from '../services/v2/shopChat';

const PAY_ICON: Record<string, { bg: string; node: (c: string) => React.ReactNode }> = {
  cod: { bg: '#0F8A5F', node: c => <Banknote size={18} color={c} /> },
  bkash: { bg: '#E2136E', node: c => <CreditCard size={18} color={c} /> },
  nagad: { bg: '#C2410C', node: c => <CreditCard size={18} color={c} /> },
  card: { bg: '#3A3A44', node: c => <CreditCard size={18} color={c} /> },
  balance: { bg: '#7C5CFF', node: c => <Wallet size={18} color={c} /> },
};
const Radio = ({ on }: { on: boolean }) => {
  const c = useColors();
  return <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? c.primaryStrong : c.textTertiary, backgroundColor: on ? c.primaryStrong : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Check size={14} color="#fff" /> : null}</View>;
};

const FAIL_COPY: Record<string, string> = {
  NOT_CONNECTED: 'This payment method is not connected yet. Nothing was charged.',
  INSUFFICIENT_FUNDS: 'Your HopeChat balance is not enough. Nothing was charged.',
  CANCELLED: 'The payment was cancelled. Nothing was charged.',
  TIMEOUT: 'The payment was not approved in time. Nothing was charged.',
  GATEWAY_ERROR: 'The payment service had a problem. Nothing was charged.',
};

export default function ShopCheckoutScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<any>();
  const shopId: string = params?.shopId;
  const token = useAppSelector(selectAuthToken);
  const { cart } = useShopStore();
  const [ordered, setOrdered] = useState<typeof cart | null>(null);
  const inCart = useMemo(() => cart.filter(l => l.product.shopId === shopId), [cart, shopId]);
  // Placing the order empties the cart, so the thank-you page keeps what was bought.
  const lines = ordered ?? inCart;
  // MOCK(backend): saved address from the Hoppi profile; empty when mocks are off, the customer types it.
  const [form, setForm] = useState({ name: '', phone: '', address: '', district: '' });
  const [balance, setBalance] = useState<number | null>(null);
  const [method, setMethod] = useState<PayMethod | null>(COD_ENABLED ? 'cod' : null);
  const [result, setResult] = useState<PlaceResult | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (token) fetchWalletBalanceBdt(token).then(setBalance); }, [token]);

  const fee = deliveryFeeBdt(form.district);
  const total = orderTotal(lines, fee);
  const methods = payMethods(balance, total);
  const missing = !form.name.trim() || !form.phone.trim() || !form.address.trim() || (DISTRICT_DELIVERY_ENABLED && !form.district.trim());
  const reason = !lines.length ? 'Your cart has no items from this shop.' : missing ? 'Fill in where to deliver.' : !method ? 'No payment method is connected yet.' : null;

  const pay = () => {
    if (!method || reason) return;
    setBusy(true);
    const r = placeOrder(shopId, method, form);
    if (r.ok) setOrdered(inCart);
    setResult(r);
    setBusy(false);
  };
  const field = { minHeight: 44, borderRadius: 12, backgroundColor: c.surface2, paddingHorizontal: 12, color: c.textPrimary, marginTop: 8 } as const;

  if (result?.ok) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title="Order placed" />
        <View style={{ alignItems: 'center', padding: 32, gap: 10 }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}><Check size={38} color="#fff" strokeWidth={3} /></View>
          <Text style={[type.title, { color: c.textPrimary }]} accessibilityRole="header">Thank you{form.name.trim() ? `, ${form.name.trim().split(' ')[0]}` : ''}</Text>
          <Text style={[type.body, { color: c.textSecondary, textAlign: 'center' }]}>{lines[0]?.product.shopName ?? 'The shop'} has your order #{result.orderId}. The confirmation and tracking are in your chat with the shop.</Text>
          <Card style={{ alignSelf: 'stretch', marginTop: 6 }}>
            <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={2}>{lines.map(l => l.product.title).join(' + ')}</Text>
            <Text style={[type.sub, { color: c.textSecondary }]}>{tk(total)} · {method === 'cod' ? 'Cash on delivery' : 'Paid from your HopeChat balance'}</Text>
          </Card>
          <Button title="Back to chat" onPress={() => nav.goBack()} style={{ alignSelf: 'stretch', marginTop: 12 }} />
          <Button variant="secondary" title="Track order" onPress={() => nav.replace('ShopOrderTracking', { orderId: result.orderId })} style={{ alignSelf: 'stretch' }} />
        </View>
      </View>
    );
  }
  if (result && !result.ok) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title="Payment" onBack={() => setResult(null)} />
        <View style={{ alignItems: 'center', padding: 32, gap: 10 }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(255,59,78,0.12)', alignItems: 'center', justifyContent: 'center' }}><X size={36} color={c.error} strokeWidth={2.6} /></View>
          <Text style={[type.title, { color: c.textPrimary }]} accessibilityRole="header">Payment didn’t go through</Text>
          <Text style={[type.body, { color: c.textSecondary, textAlign: 'center' }]}>{FAIL_COPY[result.failure]} Your order is not placed and your cart is saved.</Text>
          <Card style={{ alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[type.sub, { color: c.textSecondary }]}>Order from {lines[0]?.product.shopName ?? 'the shop'}</Text>
            <Text style={{ fontWeight: '800', color: c.textPrimary }}>{tk(total)}</Text>
          </Card>
          <Button title="Try again" onPress={pay} style={{ alignSelf: 'stretch', marginTop: 12 }} />
          {COD_ENABLED ? <Button variant="secondary" title="Pay cash on delivery instead" onPress={() => { setMethod('cod'); setResult(null); }} style={{ alignSelf: 'stretch' }} /> : null}
          <Button variant="plain" title="Choose another way to pay" onPress={() => setResult(null)} />
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Checkout" onBack={() => nav.goBack()} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 140 }}>
        <SectionLabel>Deliver to</SectionLabel>
        <Card style={{ marginHorizontal: 14 }}>
          {([['name', 'Full name'], ['phone', 'Phone number'], ['address', 'House, road, area'], ['district', 'District']] as const).map(([k, p]) => (
            <TextInput key={k} value={form[k]} onChangeText={v => setForm(f => ({ ...f, [k]: v }))} placeholder={p} accessibilityLabel={p}
              placeholderTextColor={c.placeholder} keyboardType={k === 'phone' ? 'phone-pad' : 'default'} style={field} />
          ))}
        </Card>
        <SectionLabel>Delivery</SectionLabel>
        <Group>
          <Row first icon={<Truck size={18} color="#fff" />} iconBg="#0A84FF" title="Standard delivery" subtitle={fee == null ? 'The shop sets the delivery fee.' : tk(fee)} right={<Radio on />} chevron={false} />
        </Group>
        <SectionLabel>Pay with</SectionLabel>
        <Group>
          {methods.map((m, i) => (
            <View key={m.id} accessibilityRole="radio" accessibilityState={{ selected: method === m.id, disabled: m.disabled }} accessibilityLabel={`${m.label}. ${m.note}`} style={{ opacity: m.disabled ? 0.5 : 1 }}>
              <Row first={i === 0} icon={PAY_ICON[m.id]?.node('#fff')} iconBg={PAY_ICON[m.id]?.bg} title={m.label} subtitle={m.note}
                right={<Radio on={method === m.id} />} chevron={false} onPress={m.disabled ? undefined : () => setMethod(m.id)} />
            </View>
          ))}
        </Group>
        <SectionLabel>{`Summary · ${lines[0]?.product.shopName ?? 'Shop'}`}</SectionLabel>
        <Card style={{ marginHorizontal: 14, gap: 6 }}>
          {lines.map(l => <View key={l.key} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[type.sub, { color: c.textPrimary, flex: 1 }]} numberOfLines={1}>{l.product.title} × {l.qty}</Text><Text style={{ color: c.textPrimary }}>{tk(subtotal([l]))}</Text></View>)}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[type.sub, { color: c.textSecondary }]}>Delivery</Text><Text style={{ color: c.textPrimary }}>{fee == null ? 'Set by the shop' : tk(fee)}</Text></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '800', color: c.textPrimary }}>Total</Text><Text style={{ fontWeight: '800', color: c.textPrimary }}>{tk(total)}</Text></View>
          <Text style={[type.caption, { color: c.textSecondary }]}>No extra fees: items, any offer, and delivery.</Text>
        </Card>
      </KeyboardAwareScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: insets.bottom + 12, backgroundColor: c.background, gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4 }}>
          <Text style={[type.sub, { color: c.textSecondary }]}>Total{method === 'cod' ? ' · Cash on delivery' : ''}</Text>
          <Text style={{ fontWeight: '800', fontSize: 20, color: c.textPrimary }}>{tk(total)}</Text>
        </View>
        {reason ? <Text style={[type.caption, { color: c.textSecondary, textAlign: 'center' }]}>{reason}</Text> : null}
        <Button title={method === 'cod' ? 'Place order' : 'Pay'} disabled={!!reason} loading={busy} onPress={pay} />
      </View>
    </View>
  );
}

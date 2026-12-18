/**
 * HopeChat 2.0 shsorders / shsorderdetail / shsship / shsrefund / shsneworder (order status side).
 * Route `SellerOrders` (no params). Each step posts an update card to the customer's chat (backend: order-events).
 */
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useColors } from '../context/ThemeContext';
import { Button, Card, ChipRow, EmptyState, NavHeader, Pill, type } from '../ui';
import { Dialog } from '../components/AppDialog';
import { Toast } from '../components/Toast';
import OrderCard, { STATUS_LABEL } from '../components/shop/OrderCard';
import { RefundSheet, ShipSheet } from '../components/shop/SellerOrderSheets';
import { tk } from '../components/shop/shared';
import { advanceOrder, refundOrder, sellerBucket, useShopStore, type ShopOrder } from '../services/v2/shopChat';

const TABS = [{ key: 'confirm', label: 'To confirm' }, { key: 'ship', label: 'To ship' }, { key: 'way', label: 'On the way' }, { key: 'done', label: 'Done' }, { key: 'refund', label: 'Refunds' }];
const NEXT_LABEL: Record<string, string> = { confirm: 'Confirm order', ship: 'Ship with tracking', way: 'Mark delivered', done: '', refund: 'Review refund' };

export default function SellerOrdersScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const { orders } = useShopStore();
  const [tab, setTab] = useState('confirm');
  const [ship, setShip] = useState<ShopOrder | null>(null);
  const [refund, setRefund] = useState<ShopOrder | null>(null);
  const list = orders.filter(o => sellerBucket(o) === tab);
  const act = (o: ShopOrder) => {
    const b = sellerBucket(o);
    if (b === 'confirm') { advanceOrder(o.id); Toast.show('Confirmed. The customer has an update in the chat.', 'success'); }
    else if (b === 'ship') o.status === 'confirmed' ? advanceOrder(o.id) : setShip(o);
    else if (b === 'way') Dialog.alert('Mark as delivered?', 'The customer gets an update in the chat.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Mark delivered', onPress: () => advanceOrder(o.id) }]);
    else if (b === 'refund') setRefund(o);
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Orders" onBack={() => nav.goBack()} />
      <ChipRow items={TABS.map(t => ({ key: t.key, label: `${t.label}${orders.filter(o => sellerBucket(o) === t.key).length && t.key !== 'done' ? ` · ${orders.filter(o => sellerBucket(o) === t.key).length}` : ''}` }))} active={tab} onChange={setTab} />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
        {list.length === 0 ? <EmptyState title="Nothing here" body="Orders appear here as customers place them." /> : list.map(o => (
          <View key={o.id} style={{ gap: 8 }}>
            <Text style={[type.rowTitle, { color: c.textPrimary }]}>{o.customerName}</Text>
            <OrderCard order={o} perspective="seller" onOpen={() => nav.navigate('Inbox', { conversationId: o.id, displayName: o.customerName })} />
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pill label={o.method === 'cod' ? 'Cash on delivery' : o.paid ? `Paid${o.trackingNo ? ` · ${o.courier} ${o.trackingNo}` : ''}` : `Waiting for ${o.customerName.split(' ')[0]}`} tone={o.paid ? 'ok' : 'warn'} />
              <Text style={[type.caption, { color: c.textSecondary, flex: 1 }]}>{STATUS_LABEL[o.status]} · {tk(o.totalBdt)}</Text>
              {NEXT_LABEL[tab] ? (tab === 'confirm' && o.method !== 'cod' && !o.paid
                ? <Button size="sm" variant="secondary" title="Waiting for payment" onPress={() => nav.navigate('Inbox', { conversationId: o.id, displayName: o.customerName })} />
                : <Button size="sm" variant={tab === 'way' || tab === 'refund' ? 'secondary' : 'primary'} title={NEXT_LABEL[tab]} onPress={() => act(o)} />) : null}
            </Card>
          </View>
        ))}
      </ScrollView>
      <ShipSheet order={ship} onClose={() => setShip(null)} onShip={(courier, trackingNo) => { advanceOrder(ship!.id, { courier, trackingNo }); setShip(null); }} />
      <RefundSheet order={refund} onClose={() => setRefund(null)} onRefund={n => { if (refundOrder(refund!.id, n)) Toast.show('Refund sent', 'success'); setRefund(null); }} />
    </View>
  );
}

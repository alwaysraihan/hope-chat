/**
 * HopeChat 2.0 shctrack + returns (shcproblem, shcreturn, shcreturnsent).
 * Route `ShopOrderTracking` params: { orderId: string; openProblem?: boolean }.
 */
import React, { useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Check, Flag, MessageCircle, Phone } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Card, EmptyState, Group, NavHeader, Row, SectionLabel, type } from '../ui';
import { STATUS_ICON, STATUS_LABEL } from '../components/shop/OrderCard';
import ReturnFlow from '../components/shop/ReturnFlow';
import { tk } from '../components/shop/shared';
import { getOrder, ORDER_STEPS, useShopStore } from '../services/v2/shopChat';

export default function ShopOrderTrackingScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const { params } = useRoute<any>();
  useShopStore();
  const order = getOrder(params?.orderId);
  const [problem, setProblem] = useState(!!params?.openProblem);
  if (!order) return <View style={{ flex: 1, backgroundColor: c.background }}><NavHeader title="Order" onBack={() => nav.goBack()} /><EmptyState title="Order not found" body="It may not have loaded yet." /></View>;
  const reached = (s: string) => order.timeline.find(t => t.status === s);
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={`Order #${order.id}`} subtitle={order.shopName} onBack={() => nav.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ height: 8 }} />
        <Card style={{ marginHorizontal: 14, gap: 4 }}>
          {ORDER_STEPS.map((s, i) => {
            const t = reached(s); const Icon = STATUS_ICON[s];
            const now = !!t && order.status === s && s !== 'delivered';
            const nextDone = !!ORDER_STEPS[i + 1] && !!reached(ORDER_STEPS[i + 1]);
            const when = t ? new Date(t.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Not yet';
            return (
              <View key={s} style={{ flexDirection: 'row', gap: 12 }} accessible accessibilityLabel={`${STATUS_LABEL[s]}, ${now ? 'now, ' : ''}${when}`}>
                <View style={{ alignItems: 'center', width: 26 }}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: now ? c.primaryStrong : t ? c.success : c.surface2 }}>
                    {t && !now ? <Check size={15} color="#fff" strokeWidth={3} /> : <Icon size={14} color={now ? '#fff' : c.textTertiary} />}
                  </View>
                  {i < ORDER_STEPS.length - 1 ? <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: nextDone ? c.success : c.surface2 }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: i < ORDER_STEPS.length - 1 ? 14 : 2 }}>
                  <Text style={[type.rowTitle, { color: t ? c.textPrimary : c.textSecondary }]}>{STATUS_LABEL[s]}</Text>
                  <Text style={[type.caption, { color: c.textSecondary }]}>{now ? `Now · ${when}` : when}</Text>
                </View>
              </View>
            );
          })}
          {order.status === 'refund_requested' || order.status === 'refunded' ? <Text style={[type.sub, { color: c.textPrimary }]}>{STATUS_LABEL[order.status]}</Text> : null}
        </Card>
        {order.status === 'shipped' && order.courier ? (
          <><SectionLabel>Delivery</SectionLabel>
            <Card style={{ marginHorizontal: 14, gap: 6 }}>
              <Text style={[type.rowTitle, { color: c.textPrimary }]}>{order.courier} {order.trackingNo}</Text>
              {order.riderPhone ? <Button size="md" variant="secondary" title={`Call rider ${order.riderPhone}`} icon={<Phone size={16} color={c.textPrimary} />} onPress={() => Linking.openURL(`tel:${order.riderPhone!.replace(/\s/g, '')}`)} /> : null}
            </Card></>
        ) : null}
        <SectionLabel>Items</SectionLabel>
        <Card style={{ marginHorizontal: 14, gap: 6 }}>
          {order.items.map((i, k) => <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[type.sub, { color: c.textPrimary, flex: 1 }]}>{i.title} × {i.qty}</Text><Text style={{ color: c.textPrimary }}>{tk(i.unitBdt * i.qty)}</Text></View>)}
          <Text style={[type.sub, { color: c.textSecondary }]}>Delivery {order.deliveryBdt == null ? 'set by the shop' : tk(order.deliveryBdt)}</Text>
          <Text style={{ fontWeight: '800', color: c.textPrimary }}>Total {tk(order.totalBdt)} · {order.method === 'cod' ? 'Cash on delivery' : order.paid ? 'Paid' : 'Not paid yet'}</Text>
        </Card>
        <View style={{ height: 14 }} />
        <Group>
          <Row first icon={<MessageCircle size={18} color="#fff" />} iconBg="#FF4E8C" title={`Message ${order.shopName}`} onPress={() => nav.goBack()} />
          <Row icon={<Flag size={18} color="#fff" />} iconBg="#FF9F0A" title="Return or report a problem" subtitle="Return an item, damaged, not received" onPress={() => setProblem(true)} />
        </Group>
      </ScrollView>
      <ReturnFlow order={order} visible={problem} onClose={() => setProblem(false)} />
    </View>
  );
}

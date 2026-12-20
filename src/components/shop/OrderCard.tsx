import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Receipt, Check, Package, Truck, Clock, RotateCcw, Ban } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Pill, radius, type } from '../../ui';
import type { OrderStatus, ShopOrder } from '../../services/v2/shopChat';
import { tk } from './shared';

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: 'Placed', confirmed: 'Confirmed', packed: 'Packed', shipped: 'On the way', delivered: 'Delivered',
  refund_requested: 'Refund requested', refunded: 'Refunded', cancelled: 'Cancelled',
};
export const STATUS_NEXT: Record<OrderStatus, string> = {
  placed: 'Waiting for the shop to confirm.', confirmed: 'The shop is packing it.', packed: 'Waiting for the courier.',
  shipped: 'It is on its way.', delivered: 'Delivered.', refund_requested: 'The shop replies within 48 hours.', refunded: 'The refund is done.', cancelled: 'This order was cancelled.',
};
export const STATUS_ICON: Record<OrderStatus, any> = { placed: Receipt, confirmed: Check, packed: Package, shipped: Truck, delivered: Check, refund_requested: RotateCcw, refunded: RotateCcw, cancelled: Ban };

/** shcorderthread / shsorderchat / shsupdates: a status card in the chat. Icon + words, never colour alone. */
export default function OrderCard({ order, onOpen, perspective = 'customer', title, footer }: { order: ShopOrder; onOpen: () => void; perspective?: 'customer' | 'seller'; /** Seller list: full width, customer name on top. */ title?: string; footer?: React.ReactNode }) {
  const c = useColors();
  const Icon = STATUS_ICON[order.status] ?? Clock;
  const waiting = perspective === 'seller' && order.status === 'placed' && !order.paid && order.method !== 'cod';
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Order ${order.id}, ${STATUS_LABEL[order.status]}, ${tk(order.totalBdt)}. Open`}
      style={{ width: title ? undefined : 262, borderRadius: radius.card, backgroundColor: c.cardBg, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon size={18} color={c.primaryStrong} />
        <View style={{ flex: 1 }}>
          <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>{title ?? `Order #${order.id}`}</Text>
          {title ? <Text style={[type.caption, { color: c.textSecondary }]}>Order #{order.id}</Text> : null}
        </View>
        <Pill label={STATUS_LABEL[order.status]} tone={order.status === 'delivered' ? 'ok' : order.status === 'cancelled' ? 'danger' : 'info'} />
      </View>
      {order.items.slice(0, 3).map((i, k) => <Text key={k} style={[type.sub, { color: c.textSecondary }]} numberOfLines={1}>{i.title} × {i.qty}</Text>)}
      <Text style={{ fontSize: 17, fontWeight: '800', color: c.textPrimary }}>{tk(order.totalBdt)}</Text>
      <Text style={[type.caption, { color: c.textSecondary }]}>
        {waiting ? 'Waiting for the customer to pay.' : STATUS_NEXT[order.status]}{order.trackingNo ? ` ${order.courier} ${order.trackingNo}.` : ''}
      </Text>
      {footer}
    </Pressable>
  );
}

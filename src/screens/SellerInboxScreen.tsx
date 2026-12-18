/**
 * HopeChat 2.0 shsinbox / shsinboxempty: the shop page's chats with private stages.
 * Route `SellerInbox` (no params). Stage is never shown to customers. Chat rows open `Inbox`
 * with { conversationId: chatId, displayName }. Orders waiting on the seller are one card away.
 */
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Inbox as InboxIcon, Receipt } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Avatar, Button, Card, ChipRow, EmptyState, IconButton, NavHeader, Pill, Row, SearchField, type } from '../ui';
import { Dialog } from '../components/AppDialog';
import { getState, sellerBucket, setStage, useShopStore, type InboxStage } from '../services/v2/shopChat';

const STAGES: { key: 'all' | InboxStage; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'new', label: 'New' }, { key: 'asked', label: 'Asked price' },
  { key: 'ordered', label: 'Ordered' }, { key: 'paid', label: 'Paid' }, { key: 'shipped', label: 'Shipped' },
];

export default function SellerInboxScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const { inbox, orders } = useShopStore();
  const [stage, setStageFilter] = useState<'all' | InboxStage>('all');
  const [q, setQ] = useState('');
  const list = useMemo(() => inbox.filter(i => (stage === 'all' || i.stage === stage) && i.customerName.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.at - a.at), [inbox, stage, q]);
  const waiting = orders.filter(o => sellerBucket(o) === 'confirm').length;
  const label = (s: InboxStage) => STAGES.find(x => x.key === s)!.label;
  const pickStage = (chatId: string) => Dialog.alert('Move to stage', 'Only your shop sees this.', [
    ...STAGES.filter(s => s.key !== 'all').map(s => ({ text: s.label, onPress: () => setStage(chatId, s.key as InboxStage) })),
    { text: 'Cancel', style: 'cancel' as const },
  ]);
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Shop chats" onBack={() => nav.goBack()} right={<IconButton label="Orders" icon={<Receipt size={22} color={c.textPrimary} />} onPress={() => nav.navigate('SellerOrders')} />} />
      {getState().inbox.length === 0 ? (
        <EmptyState icon={<InboxIcon size={44} color={c.textTertiary} />} title="No customer chats yet" body="When someone taps Message on a product or on your shop, they appear here with a stage you can follow." action={<Button title="Open orders" variant="secondary" onPress={() => nav.navigate('SellerOrders')} />} />
      ) : (
        <>
          <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}><SearchField value={q} onChangeText={setQ} placeholder="Search customers" /></View>
          <ChipRow items={STAGES} active={stage} onChange={k => setStageFilter(k as any)} />
          <Card style={{ marginHorizontal: 14, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => nav.navigate('SellerOrders')}>
            <Receipt size={20} color={c.primaryStrong} />
            <Text style={[type.rowTitle, { color: c.textPrimary, flex: 1 }]}>{waiting ? `${waiting} order${waiting > 1 ? 's' : ''} to confirm` : 'Orders'}</Text>
          </Card>
          <FlatList data={list} keyExtractor={i => i.chatId} ListEmptyComponent={<EmptyState title="No chats in this stage" />}
            renderItem={({ item }) => (
              <Row icon={<Avatar name={item.customerName} size={44} />} title={item.customerName} subtitle={item.lastMessage}
                value={item.unread ? `${item.unread} new` : undefined}
                onPress={() => nav.navigate('Inbox', { conversationId: item.chatId, displayName: item.customerName })}
                right={<Pressable onPress={() => pickStage(item.chatId)} accessibilityRole="button" accessibilityLabel={`Stage ${label(item.stage)}. Change`} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 8 }}><Pill label={label(item.stage)} tone="info" /></Pressable>} />
            )} />
          <Text style={[type.caption, { color: c.textSecondary, textAlign: 'center', padding: 8 }]}>Stages are private. Customers never see them.</Text>
        </>
      )}
    </View>
  );
}

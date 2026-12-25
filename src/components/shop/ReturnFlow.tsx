import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check, Clock, Flag, Package, RotateCcw } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Group, Row, type } from '../../ui';
import { returnDeadline, submitReturn, type ShopOrder } from '../../services/v2/shopChat';
import { ShopSheet } from './shared';

const REASONS = ['Wrong colour or size', 'Damaged', 'Not as described', 'Changed my mind'];

/** shcproblem / shcreturn / shcreturnsent in one sheet. Photos: no picker wired yet, so they are sent in the chat. */
export default function ReturnFlow({ order, visible, onClose }: { order: ShopOrder; visible: boolean; onClose: () => void }) {
  const c = useColors();
  const [step, setStep] = useState<'problem' | 'form' | 'sent'>('problem');
  const [reason, setReason] = useState(REASONS[0]);
  const [refundTo, setRefundTo] = useState<'ORIGINAL' | 'BALANCE'>(order.method === 'cod' ? 'BALANCE' : 'ORIGINAL');
  const [replyBy, setReplyBy] = useState(returnDeadline(Date.now()));
  const close = () => { setStep('problem'); onClose(); };
  const radio = (label: string, sub: string | undefined, on: boolean, press: () => void) => (
    <Pressable key={label} onPress={press} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? c.primaryStrong : c.textTertiary, backgroundColor: on ? c.primaryStrong : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Check size={14} color="#fff" /> : null}</View>
      <View style={{ flex: 1 }}><Text style={[type.rowTitle, { color: c.textPrimary }]}>{label}</Text>{sub ? <Text style={[type.caption, { color: c.textSecondary }]}>{sub}</Text> : null}</View>
    </Pressable>
  );
  return (
    <ShopSheet visible={visible} onClose={close} title={step === 'problem' ? 'What is the problem?' : step === 'form' ? 'Return an item' : 'Request sent'}
      footer={step === 'form' ? <Button title="Send return request" onPress={() => { setReplyBy(submitReturn(order.id, reason, refundTo).replyBy); setStep('sent'); }} /> : step === 'sent' ? <Button title="Back to chat" onPress={close} /> : undefined}>
      {step === 'problem' ? (
        <>
          <Group style={{ marginHorizontal: 0, backgroundColor: c.surface }}>
            <Row first icon={<RotateCcw size={18} color="#fff" />} iconBg="#0A84FF" title="I Want to Return an Item" subtitle="Once it arrives, within 7 days" onPress={() => setStep('form')} />
            <Row icon={<Package size={18} color="#fff" />} iconBg="#FF9F0A" title="It Arrived Damaged or Wrong" subtitle="Add a photo, the shop replies in 48 h" onPress={() => setStep('form')} />
            <Row icon={<Clock size={18} color="#fff" />} iconBg="#8E8E99" title="It Hasn’t Arrived" subtitle="Usually after the date shown" onPress={() => setStep('form')} />
            <Row icon={<Flag size={18} color="#fff" />} iconBg="#FF3B4E" title="Report the Shop" subtitle="Fraud or unsafe behaviour" onPress={() => setStep('form')} />
          </Group>
          <Text style={[type.sub, { color: c.textSecondary, marginTop: 10 }]}>The shop is asked first. If you cannot agree, Hopenity support steps in.</Text>
        </>
      ) : step === 'form' ? (
        <>
          <Text style={[type.sectionLabel, { color: c.textSecondary }]}>Item</Text>
          {order.items.map(i => <Text key={i.title} style={[type.rowTitle, { color: c.textPrimary, paddingVertical: 8 }]}>{i.title}</Text>)}
          <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 10 }]}>Why</Text>
          {REASONS.map(r => radio(r, undefined, reason === r, () => setReason(r)))}
          <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 10 }]}>Refund to</Text>
          {radio('Original payment method', order.method === 'cod' ? 'Cash orders are refunded to your balance' : undefined, refundTo === 'ORIGINAL', () => setRefundTo('ORIGINAL'))}
          {radio('HopeChat balance', 'After the shop approves', refundTo === 'BALANCE', () => setRefundTo('BALANCE'))}
          <Text style={[type.sub, { color: c.textSecondary, marginTop: 10 }]}>The shop replies within 48 hours. You can send photos in your chat with the shop.</Text>
        </>
      ) : (
        <View style={{ gap: 6 }}>
          <Text style={[type.headline, { color: c.textPrimary }]}>Return request sent</Text>
          <Text style={[type.body, { color: c.textSecondary }]}>{order.items[0]?.title} · {reason}</Text>
          <Text style={[type.body, { color: c.textPrimary }]}>{order.shopName} will reply by {new Date(replyBy).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}. The request is in your chat with the shop, so the whole story is in one place.</Text>
        </View>
      )}
    </ShopSheet>
  );
}

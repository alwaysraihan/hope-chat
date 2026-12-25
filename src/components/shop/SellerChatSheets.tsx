/** Seller tools inside a shop chat (prototype shsmenu, shscustomer, shscartreq, shsneworder, shscall). */
import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Check, ClipboardList, Phone, ShoppingBag, ShoppingCart, Tag, X, Zap } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Avatar, Button, Chip, Group, Row, type } from '../../ui';
import type { InboxStage, ShopOrder, ShopProduct } from '../../services/v2/shopChat';
import { ShopSheet, Stepper, Thumb, tk } from './shared';

const ic = { size: 18, color: '#fff' } as const;
export type ShopTool = 'products' | 'offer' | 'cart' | 'order' | 'call' | 'replies';
export type CallPlan = { kind: 'Video' | 'Voice'; when: string | null; products: ShopProduct[] };

function Segment<T extends string>({ items, value, onChange }: { items: readonly T[]; value: T; onChange: (v: T) => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 2, borderRadius: 12, backgroundColor: c.surface2, marginBottom: 10 }}>
      {items.map(i => (
        <Pressable key={i} onPress={() => onChange(i)} accessibilityRole="tab" accessibilityState={{ selected: i === value }} style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: i === value ? c.cardBg : 'transparent' }}>
          <Text style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: i === value ? '700' : '500' }}>{i}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ShopToolsSheet({ visible, name, onPick, onClose }: { visible: boolean; name: string; onPick: (t: ShopTool) => void; onClose: () => void }) {
  const c = useColors();
  // Let this sheet leave first: iOS will not open a second one while it closes.
  const go = (t: ShopTool) => () => { onClose(); setTimeout(() => onPick(t), 350); };
  return (
    <ShopSheet visible={visible} title="Shop tools" onClose={onClose}>
      <Group style={{ marginHorizontal: 0, backgroundColor: c.surface }}>
        <Row first iconBg="#FF4E8C" icon={<ShoppingBag {...ic} />} title="Send Products" subtitle="Pick from your catalogue" onPress={go('products')} />
        <Row iconBg="#7C5CFF" icon={<Tag {...ic} />} title="Custom Offer" subtitle="Special price, bundle or expiry" onPress={go('offer')} />
        <Row iconBg="#0A84FF" icon={<ShoppingCart {...ic} />} title="Ask to See Their Cart" subtitle={`Only if ${name} agrees`} onPress={go('cart')} />
        <Row iconBg="#FF9F0A" icon={<ClipboardList {...ic} />} title="Create an Order" subtitle={`${name} reviews and pays at checkout`} onPress={go('order')} />
        <Row iconBg="#1FB37A" icon={<Phone {...ic} />} title="Arrange a Call" subtitle="Now or later" onPress={go('call')} />
        <Row iconBg="#14B8A6" icon={<Zap {...ic} />} title="Saved Replies" subtitle="Type / to use one" onPress={go('replies')} />
      </Group>
    </ShopSheet>
  );
}

const STAGES: { key: InboxStage; label: string }[] = [
  { key: 'new', label: 'New' }, { key: 'asked', label: 'Asked price' }, { key: 'ordered', label: 'Ordered' }, { key: 'paid', label: 'Paid' }, { key: 'shipped', label: 'Shipped' },
];

export function CustomerSheet({ visible, name, stage, orders, onStage, onOrder, onClose }: { visible: boolean; name: string; stage: InboxStage; orders: ShopOrder[]; onStage: (s: InboxStage) => void; onOrder: (o: ShopOrder) => void; onClose: () => void }) {
  const c = useColors();
  const [note, setNote] = useState('');
  const spent = orders.filter(o => o.paid).reduce((n, o) => n + o.totalBdt, 0);
  const last = orders[0]?.timeline[0]?.at;
  const fact = (v: string, l: string) => (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: c.textPrimary, fontSize: 18, fontWeight: '800' }}>{v}</Text>
      <Text style={[type.caption, { color: c.textSecondary }]}>{l}</Text>
    </View>
  );
  return (
    <ShopSheet visible={visible} title="Customer" onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={name} size={52} />
        <Text style={[type.title, { color: c.textPrimary, flex: 1 }]} numberOfLines={1}>{name}</Text>
      </View>
      <View style={{ flexDirection: 'row', paddingVertical: 16 }}>
        {fact(String(orders.length), 'Orders')}
        {fact(tk(spent), 'Total spent')}
        {fact(last ? new Date(last).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'None', 'Last order')}
      </View>
      <Text style={[type.sectionLabel, { color: c.textSecondary, marginBottom: 8 }]}>Stage in your inbox</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {STAGES.map(s => <Chip key={s.key} label={s.label} active={s.key === stage} onPress={() => onStage(s.key)} />)}
      </View>
      <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 16, marginBottom: 6 }]}>Private note</Text>
      <TextInput value={note} onChangeText={setNote} multiline placeholder="Sizes, colours, delivery preferences" placeholderTextColor={c.placeholder} accessibilityLabel="Private note" style={{ minHeight: 72, borderRadius: 14, backgroundColor: c.surface2, padding: 12, color: c.textPrimary, fontSize: 15, textAlignVertical: 'top' }} />
      <Text style={[type.caption, { color: c.textSecondary, marginTop: 6 }]}>Only people who manage this shop see the stage and note.</Text>
      {orders.length ? (
        <>
          <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 16, marginBottom: 6 }]}>Past orders</Text>
          <Group style={{ marginHorizontal: 0, backgroundColor: c.surface }}>
            {orders.map((o, i) => <Row key={o.id} first={i === 0} title={`#${o.id} · ${o.items[0]?.title ?? ''}`} subtitle={tk(o.totalBdt)} onPress={() => onOrder(o)} />)}
          </Group>
        </>
      ) : null}
    </ShopSheet>
  );
}

export function AskCartSheet({ visible, name, onSend, onClose }: { visible: boolean; name: string; onSend: () => void; onClose: () => void }) {
  const c = useColors();
  const line = (icon: React.ReactNode, bg: string, t: string, s: string) => (
    <View accessible style={{ flexDirection: 'row', gap: 12, paddingVertical: 10 }}>
      <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={[type.rowTitle, { color: c.textPrimary }]}>{t}</Text>
        <Text style={[type.caption, { color: c.textSecondary }]}>{s}</Text>
      </View>
    </View>
  );
  return (
    <ShopSheet visible={visible} title={`Ask to see ${name}’s cart`} onClose={onClose}
      footer={<><Button title="Send request" onPress={() => { onClose(); onSend(); }} /><Button variant="secondary" title="Not now" onPress={onClose} /></>}>
      <Text style={[type.sub, { color: c.textSecondary }]}>{name} decides. You see the cart only after they agree, and they can stop at any time.</Text>
      {line(<Check {...ic} />, '#1FB37A', 'You will see', 'Items from your shop in their cart, and quantities')}
      {line(<X {...ic} />, '#8E8E93', 'You won’t see', 'Other shops, payment details or their address')}
      {line(<ShoppingCart {...ic} />, '#0A84FF', 'You can', 'Add or remove your shop’s items. Each change is posted in this chat')}
    </ShopSheet>
  );
}

const CALL_TIMES = ['Today, 6:30 PM', 'Tomorrow, 11:00 AM', 'Tomorrow, 3:00 PM', 'Tomorrow, 6:30 PM'];

export function ArrangeCallSheet({ visible, name, products, reschedule, onDone, onClose }: { visible: boolean; name: string; products: ShopProduct[]; /** Set to change the time of an invite that was already sent. */ reschedule?: CallPlan | null; onDone: (p: CallPlan) => void; onClose: () => void }) {
  const c = useColors();
  const [mode, setMode] = useState<'Call now' | 'Schedule'>('Call now');
  const [kind, setKind] = useState<'Video' | 'Voice'>('Video');
  const [ids, setIds] = useState<string[]>([]);
  const [when, setWhen] = useState(CALL_TIMES[3]);
  const picked = products.filter(p => ids.includes(p.id));
  useEffect(() => {
    if (!visible) return;
    if (!reschedule) { setMode('Call now'); return; }
    setMode('Schedule'); setKind(reschedule.kind); setIds(reschedule.products.map(p => p.id)); setWhen(reschedule.when ?? CALL_TIMES[3]);
  }, [visible, reschedule]);
  const again = !!reschedule;
  return (
    <ShopSheet visible={visible} title={again ? 'Reschedule call' : 'Arrange a call'} onClose={onClose}
      footer={<Button title={again ? 'Send new time' : mode === 'Call now' ? `Call ${name} now` : 'Send call invite'} onPress={() => { onClose(); onDone({ kind, when: mode === 'Call now' ? null : when, products: picked }); }} />}>
      {again ? null : <Segment items={['Call now', 'Schedule'] as const} value={mode} onChange={setMode} />}
      <Segment items={['Video', 'Voice'] as const} value={kind} onChange={setKind} />
      <Text style={[type.sectionLabel, { color: c.textSecondary, marginVertical: 6 }]}>Products to show during the call</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {products.map(p => <Chip key={p.id} label={p.title} active={ids.includes(p.id)} onPress={() => setIds(ids.includes(p.id) ? ids.filter(x => x !== p.id) : [...ids, p.id])} />)}
      </View>
      {mode === 'Schedule' ? (
        <>
          <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 14, marginBottom: 6 }]}>When</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{CALL_TIMES.map(t => <Chip key={t} label={t} active={t === when} onPress={() => setWhen(t)} />)}</View>
        </>
      ) : null}
      <Text style={[type.caption, { color: c.textSecondary, marginTop: 12 }]}>{mode === 'Call now' ? `${name} can decline, and you can keep chatting.` : 'You both get a reminder 15 minutes before.'}</Text>
    </ShopSheet>
  );
}

export function NewOrderSheet({ visible, name, products, editing, onSend, onClose }: { visible: boolean; name: string; products: ShopProduct[]; /** Set to change an order that was already sent (before the customer confirms). */ editing?: { lines: { p: ShopProduct; qty: number }[]; pay: string } | null; onSend: (lines: { p: ShopProduct; qty: number }[], pay: string) => void; onClose: () => void }) {
  const c = useColors();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [pay, setPay] = useState(`${name} chooses`);
  useEffect(() => {
    if (!visible) return;
    setQty(editing ? Object.fromEntries(editing.lines.map(l => [l.p.id, l.qty])) : {});
    setPay(editing?.pay ?? `${name} chooses`);
  }, [visible, editing, name]);
  const lines = products.filter(p => qty[p.id] > 0).map(p => ({ p, qty: qty[p.id] }));
  const total = lines.reduce((n, l) => n + l.p.priceBdt * l.qty, 0);
  return (
    <ShopSheet visible={visible} title={editing ? 'Edit order' : 'New order'} onClose={onClose}
      footer={<><Button title={editing ? `Save changes${lines.length ? ` · ${tk(total)}` : ''}` : lines.length ? `Send order · ${tk(total)}` : 'Send order to chat'} disabled={!lines.length} onPress={() => { onClose(); onSend(lines, pay); setQty({}); }} />
        <Text style={[type.caption, { color: c.textSecondary, textAlign: 'center' }]}>{name} reviews and pays. You can edit until they confirm.</Text></>}>
      {products.map(p => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, opacity: p.stock ? 1 : 0.5 }}>
          <Thumb uri={p.imageUrl} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[type.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>{p.title}</Text>
            <Text style={[type.caption, { color: c.textSecondary }]}>{tk(p.priceBdt)} · {p.stock ? `${p.stock} in stock` : 'Out of stock'}</Text>
          </View>
          {p.stock ? <Stepper label={p.title} value={qty[p.id] ?? 0} max={p.stock} onChange={v => setQty({ ...qty, [p.id]: v })} /> : null}
        </View>
      ))}
      <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 12, marginBottom: 6 }]}>Payment</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[`${name} chooses`, 'Cash on delivery only', 'Online only'].map(o => <Chip key={o} label={o} active={pay === o} onPress={() => setPay(o)} />)}
      </View>
    </ShopSheet>
  );
}

/** Card with a small titled strip, used for requests, orders and calls in a shop chat. */
export function EventCard({ icon, title, body, children }: { icon?: React.ReactNode; title: string; body?: string; children?: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ width: 280, borderRadius: 18, borderWidth: 1, borderColor: c.hairline, backgroundColor: c.cardBg, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 36, backgroundColor: c.surface2 }}>
        {icon}
        <Text style={{ flex: 1, color: c.textPrimary, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>{title}</Text>
      </View>
      <View style={{ padding: 12, gap: 8 }}>
        {body ? <Text style={[type.sub, { color: c.textPrimary }]}>{body}</Text> : null}
        {children}
      </View>
    </View>
  );
}

/** shsorderdetail: what the seller sent, in words. The customer has not confirmed yet. */
export function OrderDetailSheet({ visible, name, lines, pay, onEdit, onClose }: { visible: boolean; name: string; lines: { p: ShopProduct; qty: number }[]; pay: string; onEdit: () => void; onClose: () => void }) {
  const c = useColors();
  const total = lines.reduce((n, l) => n + l.p.priceBdt * l.qty, 0);
  return (
    <ShopSheet visible={visible} title="Order details" onClose={onClose} footer={<Button variant="secondary" title="Edit order" onPress={onEdit} />}>
      <Text style={[type.sub, { color: c.textSecondary, marginBottom: 8 }]}>Waiting for {name} to review and pay. You can edit until they confirm.</Text>
      {lines.map(l => (
        <View key={l.p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 }}>
          <Thumb uri={l.p.imageUrl} size={44} />
          <Text style={[type.rowTitle, { color: c.textPrimary, flex: 1 }]} numberOfLines={2}>{l.p.title} × {l.qty}</Text>
          <Text style={{ color: c.textPrimary, fontWeight: '700' }}>{tk(l.p.priceBdt * l.qty)}</Text>
        </View>
      ))}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 }}>
        <Text style={[type.rowTitle, { color: c.textPrimary }]}>Total</Text>
        <Text style={{ color: c.textPrimary, fontSize: 18, fontWeight: '800' }}>{tk(total)}</Text>
      </View>
      <Text style={[type.caption, { color: c.textSecondary }]}>Payment: {pay}. Delivery is added at checkout.</Text>
    </ShopSheet>
  );
}

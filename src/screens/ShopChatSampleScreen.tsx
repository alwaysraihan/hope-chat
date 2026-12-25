/**
 * Sample shop chat, as a customer or as the seller. Debug builds only: the server has no shop
 * conversations yet (backend guide section 16), so nothing here is sent to anyone. It puts every
 * shop card and sheet in one thread so the whole flow can be used and reviewed.
 */
import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, ClipboardList, Lock, Phone, Plus, Send, Share2, ShoppingCart, User, Zap } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Avatar, Button, Chip, EmptyState, IconButton, NavHeader, Pill, type } from '../ui';
import { Toast } from '../components/Toast';
import { Dialog } from '../components/AppDialog';
import { V2_MOCKS_ENABLED } from '../services/v2/mockFlag';
import AddedToCartToast from '../components/shop/AddedToCartToast';
import CallAboutSheet from '../components/shop/CallAboutSheet';
import CartAccessConsentSheet from '../components/shop/CartAccessConsentSheet';
import OfferBuilderSheet from '../components/shop/OfferBuilderSheet';
import OfferCard from '../components/shop/OfferCard';
import OrderCard from '../components/shop/OrderCard';
import ProductCard from '../components/shop/ProductCard';
import ProductCarousel from '../components/shop/ProductCarousel';
import ProductPickerSheet from '../components/shop/ProductPickerSheet';
import SavedRepliesSheet from '../components/shop/SavedRepliesSheet';
import ShareOfferSheet from '../components/shop/ShareOfferSheet';
import { ArrangeCallSheet, AskCartSheet, CustomerSheet, EventCard, NewOrderSheet, OrderDetailSheet, ShopToolsSheet, type CallPlan, type ShopTool } from '../components/shop/SellerChatSheets';
import { tk } from '../components/shop/shared';
import {
  DAY_MS, addToCart, cartCount, claimOffer, createOffer, fillReply, getAccess, isInCart, requestAccess, respondAccess, sampleProducts, setRestockReminder, setStage,
  useShopStore, type ShopOffer, type ShopProduct,
} from '../services/v2/shopChat';

type Item =
  | { k: 'text'; mine: boolean; text: string }
  | { k: 'note'; text: string }
  | { k: 'product'; p: ShopProduct; sent?: number }
  | { k: 'carousel'; ps: ShopProduct[] }
  | { k: 'offer'; o: ShopOffer }
  | { k: 'access' }
  | { k: 'order'; id: string }
  | { k: 'newOrder'; lines: { p: ShopProduct; qty: number }[]; pay: string }
  | { k: 'call'; plan: CallPlan; cancelled?: boolean };
const SHOP = { id: 'shop-1', name: 'Tangail Taat Ghar' };

const start = (seller: boolean, ps: ShopProduct[]): Item[] => {
  const t = (mine: boolean, text: string): Item => ({ k: 'text', mine, text });
  if (seller) return [t(false, 'Assalamu alaikum, Jamdani saree-ta ki ache?'), t(true, `Walaikum assalam! Ji ache, 2 ta color e. Dam ${tk(ps[0].priceBdt)}`), t(false, 'Eid er age pabo? Ar dam ektu kombe?')];
  const items = ps.slice(0, 2).map(p => ({ productId: p.id, title: p.title, qty: 1, offerUnitBdt: p.priceBdt, regularUnitBdt: p.priceBdt, stock: p.stock }));
  return [
    t(false, 'Assalamu alaikum! Eid collection niye ashchi.'), t(true, 'Wa alaikum assalam. Maroon jamdani ache?'), t(false, 'Ji ache. Ei ta dekhen'),
    { k: 'product', p: ps[0], sent: ps[0].priceBdt - 200 }, t(false, 'Matching kichu dekhai'), { k: 'carousel', ps }, t(false, 'Apnar jonno ekta bundle price korechi'),
    { k: 'offer', o: { id: 'sample', items, bundleBdt: Math.round(items.reduce((n, i) => n + i.regularUnitBdt, 0) * 0.95), expiresAt: Date.now() + 3 * DAY_MS } },
    { k: 'access' }, { k: 'order', id: 'HP-4830' },
  ];
};

export default function ShopChatSampleScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  if (!V2_MOCKS_ENABLED) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title="Shop Chat" onBack={() => nav.goBack()} />
        <EmptyState title="Not available yet" body="Shop chats need an update on our side first." />
      </View>
    );
  }
  return <Sample />;
}

function Sample() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const nav = useNavigation<any>();
  const { params } = useRoute<any>();
  const seller = params?.as === 'seller';
  const name: string = seller ? params?.name ?? 'Tanvir Ahmed' : SHOP.name;
  const first = name.split(' ')[0];
  const { cart, orders, replies, inbox, restock } = useShopStore();
  const products = sampleProducts();
  const [items, setItems] = useState<Item[]>(() => start(seller, products));
  const [text, setText] = useState('');
  const [sheet, setSheet] = useState<ShopTool | 'tools' | 'customer' | 'consent' | null>(null);
  const [callP, setCallP] = useState<ShopProduct | null>(null);
  const [editOrder, setEditOrder] = useState<number | null>(null);
  const [openOrder, setOpenOrder] = useState<number | null>(null);
  const [resched, setResched] = useState<number | null>(null);
  const [shareOffer, setShareOffer] = useState<ShopOffer | null>(null);
  const [added, setAdded] = useState<{ text: string; undo: () => void } | null>(null);
  const scroll = useRef<any>(null);
  const close = () => setSheet(null);
  const rowBtn = (title: string, onPress: () => void) => <Button size="md" variant="secondary" title={title} onPress={onPress} style={{ flex: 1, height: 44 }} />;
  const patch = (n: number, f: (i: Item) => Item) => setItems(x => x.map((it, k) => (k === n ? f(it) : it)));
  const cancelCall = (n: number) => Dialog.alert('Cancel this call?', `${first} will see that the call was cancelled.`, [
    { text: 'Keep call', style: 'cancel' },
    { text: 'Cancel call', style: 'destructive', onPress: () => { patch(n, it => (it.k === 'call' ? { ...it, cancelled: true } : it)); Toast.info('Call cancelled. Sample chat, nothing was sent.'); } },
  ]);
  const post = (...i: Item[]) => setItems(x => [...x, ...i]);
  const access = getAccess(SHOP.id);
  const row = inbox.find(i => i.customerName === name);
  const slash = seller && text.startsWith('/') ? replies.filter(r => r.shortcut.startsWith(text.trim().toLowerCase())) : [];
  const send = () => { const t = text.trim(); if (t) { post({ k: 'text', mine: true, text: t }); setText(''); } };
  const add = (p: ShopProduct) => {
    const r = addToCart(p, p.variants?.[0]);
    if (r.ok) setAdded({ text: `${p.title} added`, undo: r.undo! });
    else Toast.info(r.reason === 'out' ? 'Sold out' : 'You already have the most you can add.');
  };
  const notify = (p: ShopProduct, on: boolean) => { setRestockReminder(p.id, on); Toast.info(on ? 'We’ll tell you here when it’s back' : 'Reminder off'); };

  const body = (i: Item, n: number) => {
    switch (i.k) {
      case 'product': return <ProductCard readOnly={seller} product={i.p} sentPriceBdt={i.sent} inCart={isInCart(cart, i.p.id)} notifyOn={restock.includes(i.p.id)} onAdd={add} onNotify={notify} onCall={setCallP} onViewCart={() => nav.navigate('ShopCart', { shopId: SHOP.id })} onAskShop={p => setText(`${p.title} er dam ta ektu bolben?`)} />;
      case 'carousel': return <ProductCarousel readOnly={seller} products={i.ps.map(product => ({ product }))} cart={cart} restock={restock} onAdd={add} onNotify={notify} onCall={setCallP} onViewCart={() => nav.navigate('ShopCart', { shopId: SHOP.id })} />;
      case 'offer': return (
        <View style={{ gap: 8, alignItems: seller ? 'flex-end' : 'flex-start' }}>
          <OfferCard offer={i.o} perspective={seller ? 'seller' : 'customer'} onClaim={() => { if (claimOffer(i.o, SHOP)) Toast.success('Offer added to your cart'); }} />
          {seller ? <Button size="md" variant="secondary" title="Share outside HopeChat" icon={<Share2 size={16} color={c.textPrimary} />} onPress={() => setShareOffer(i.o)} style={{ height: 44 }} /> : null}
        </View>);
      case 'order': { const o = orders.find(x => x.id === i.id); return o ? <OrderCard order={o} perspective={seller ? 'seller' : 'customer'} onOpen={() => nav.navigate('ShopOrderTracking', { orderId: o.id })} /> : null; }
      case 'newOrder': return (
        <EventCard icon={<ClipboardList size={16} color={c.textPrimary} />} title={`Order · Waiting for ${first}`} body={i.lines.map(l => `${l.p.title} × ${l.qty}`).join('\n')}>
          <Text style={{ color: c.textPrimary, fontSize: 18, fontWeight: '800' }}>{tk(i.lines.reduce((n, l) => n + l.p.priceBdt * l.qty, 0))}</Text>
          <Text style={[type.caption, { color: c.textSecondary }]}>Payment: {i.pay}</Text>
          {seller ? <View style={{ flexDirection: 'row', gap: 8 }}>{rowBtn('Edit', () => setEditOrder(n))}{rowBtn('Open', () => setOpenOrder(n))}</View> : null}
        </EventCard>);
      case 'call': return (
        <EventCard icon={<Calendar size={16} color={c.textPrimary} />} title={`${i.plan.kind} call · ${i.plan.when}`} body={i.plan.products.length ? `About: ${i.plan.products.map(p => p.title).join(', ')}` : 'No products attached'}>
          <Pill label={i.cancelled ? 'Cancelled' : `Waiting for ${first}`} tone={i.cancelled ? 'danger' : 'info'} />
          {seller && !i.cancelled ? <View style={{ flexDirection: 'row', gap: 8 }}>{rowBtn('Reschedule', () => setResched(n))}{rowBtn('Cancel', () => cancelCall(n))}</View> : null}
        </EventCard>);
      case 'access': return seller ? (
        <EventCard icon={<ShoppingCart size={16} color={c.textPrimary} />} title="Cart access request" body={`You asked to see ${first}’s items from ${SHOP.name} only.`}>
          <Pill label={access.state === 'accepted' ? 'Accepted' : access.state === 'declined' ? 'Declined' : 'Pending'} tone={access.state === 'accepted' ? 'ok' : access.state === 'declined' ? 'danger' : 'warn'} />
          {access.state === 'accepted' ? <Button size="md" variant="secondary" title="View cart" onPress={() => nav.navigate('SellerCartView', { shopId: SHOP.id, customerName: first })} /> : null}
          {access.state === 'pending' ? <View style={{ flexDirection: 'row', gap: 8 }}><Chip label="Sample: accept" onPress={() => respondAccess(SHOP.id, true)} /><Chip label="Sample: decline" onPress={() => respondAccess(SHOP.id, false)} /></View> : null}
        </EventCard>
      ) : (
        <EventCard icon={<ShoppingCart size={16} color={c.textPrimary} />} title={`${SHOP.name} asks to help with your cart`} body={access.state === 'accepted' ? 'You are sharing this shop’s items. You can stop from your cart.' : access.state === 'declined' ? 'You said no. Your cart stays private.' : 'This is only a request. Nothing is shared until you choose.'}>
          {access.state === 'accepted' || access.state === 'declined' ? null : <Button size="md" title="Review request" onPress={() => setSheet('consent')} />}
        </EventCard>);
      default: return null;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      <NavHeader title={name} background={c.cardBg} onBack={() => nav.goBack()}
        right={seller ? <IconButton label="Customer" icon={<User size={22} color={c.textPrimary} />} onPress={() => setSheet('customer')} />
          : <IconButton label={`Cart, ${cartCount(cart)} items`} icon={<ShoppingCart size={22} color={c.textPrimary} />} onPress={() => nav.navigate('ShopCart', { shopId: SHOP.id })} />} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {seller ? (
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 8 }}>
            <Chip label="Send products" onPress={() => setSheet('products')} /><Chip label="Offer" onPress={() => setSheet('offer')} /><Chip label="Order" onPress={() => setSheet('order')} />
          </View>
        ) : null}
        <ScrollView ref={scroll} onContentSizeChange={() => { if (seller) scroll.current?.scrollToEnd({ animated: true }); }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, gap: 10 }}>
          {!seller ? (
            <View style={{ alignItems: 'center', gap: 4, paddingVertical: 10 }}>
              <Avatar name={name} size={64} />
              <Text style={[type.title, { color: c.textPrimary }]}>{name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Lock size={12} color={c.textSecondary} /><Text style={[type.caption, { color: c.textSecondary }]}>The shop can’t see your cart unless you allow it</Text></View>
            </View>
          ) : null}
          <Text style={[type.caption, { color: c.textSecondary, textAlign: 'center' }]}>Sample chat. Nothing here is sent.</Text>
          {items.map((i, n) => {
            if (i.k === 'note') return <Text key={n} style={[type.caption, { color: c.textSecondary, textAlign: 'center' }]}>{i.text}</Text>;
            if (i.k === 'text') return <View key={n} style={{ alignSelf: i.mine ? 'flex-end' : 'flex-start', maxWidth: 290, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: i.mine ? c.bubbleOut : c.bubbleIn }}><Text style={{ fontSize: 15.5, color: i.mine ? c.bubbleTextOut : c.bubbleTextIn }}>{i.text}</Text></View>;
            return <View key={n} style={{ alignSelf: seller ? 'flex-end' : 'flex-start', maxWidth: '100%' }}>{body(i, n)}</View>;
          })}
        </ScrollView>
        {slash.length ? (
          <View style={{ borderTopWidth: 0.5, borderColor: c.hairline }}>
            {slash.map(r => (
              <Pressable key={r.id} onPress={() => setText(fillReply(r.text, { name: first, shop: SHOP.name }))} accessibilityRole="button" accessibilityLabel={`Use reply ${r.shortcut}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 16 }}>
                <Text style={{ color: c.primaryStrong, fontWeight: '700' }}>{r.shortcut}</Text><Text style={{ flex: 1, color: c.textSecondary }} numberOfLines={1}>{r.text}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingTop: 8, paddingBottom: Math.max(10, insets.bottom), borderTopWidth: 0.5, borderColor: c.hairline }}>
          {seller ? <><IconButton label="Shop tools" icon={<Plus size={25} color={c.primary} />} onPress={() => setSheet('tools')} /><IconButton label="Saved replies" icon={<Zap size={21} color={c.textPrimary} />} onPress={() => setSheet('replies')} /></> : <IconButton label={`Call ${name}`} icon={<Phone size={21} color={c.textPrimary} />} onPress={() => setCallP(products[0])} />}
          <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={c.placeholder} accessibilityLabel="Message" style={{ flex: 1, minHeight: 42, borderRadius: 21, paddingHorizontal: 16, backgroundColor: c.surface, color: c.textPrimary, fontSize: 15.5 }} />
          <IconButton label="Send" icon={<Send size={21} color={text.trim() ? c.primary : c.textTertiary} />} onPress={send} />
        </View>
      </KeyboardAvoidingView>
      {added ? <AddedToCartToast message={added.text} onViewCart={() => { setAdded(null); nav.navigate('ShopCart', { shopId: SHOP.id }); }} onUndo={() => { added.undo(); setAdded(null); }} onDismiss={() => setAdded(null)} /> : null}

      <CallAboutSheet visible={!!callP} product={callP} shopName={SHOP.name} onClose={() => setCallP(null)} onCallNow={() => Toast.info('Sample chat. No call was placed.')} onBook={p => post({ k: 'note', text: `Call booked about ${p.title} (sample)` })} />
      <CartAccessConsentSheet visible={sheet === 'consent'} shopName={SHOP.name} onClose={close} onChoose={ch => { close(); respondAccess(SHOP.id, ch !== 'no', ch === 'always' ? 'always' : 'order'); }} />
      {seller ? (
        <>
          <ShopToolsSheet visible={sheet === 'tools'} name={first} onClose={close} onPick={setSheet} />
          <CustomerSheet visible={sheet === 'customer'} name={name} stage={row?.stage ?? 'new'} orders={orders.filter(o => o.customerName === name)} onClose={close} onStage={s => row && setStage(row.chatId, s)} onOrder={o => { close(); nav.navigate('SellerOrders', { orderId: o.id }); }} />
          <ProductPickerSheet visible={sheet === 'products'} products={products} onClose={close} onSend={(ps, fmt, msg) => { close(); if (msg.trim()) post({ k: 'text', mine: true, text: msg.trim() }); post(...(fmt === 'carousel' && ps.length > 1 ? [{ k: 'carousel', ps } as Item] : ps.map(p => ({ k: 'product', p }) as Item))); }} />
          <OfferBuilderSheet visible={sheet === 'offer'} products={products} onClose={close} onCreate={(its, bundle, exp) => { const o = createOffer(its, bundle, exp); close(); if (o) post({ k: 'offer', o }); }} />
          <AskCartSheet visible={sheet === 'cart'} name={first} onClose={close} onSend={() => { const r = requestAccess(SHOP.id); if (r.ok) post({ k: 'access' }); else Toast.info('You can ask again after 7 days.'); }} />
          <NewOrderSheet visible={sheet === 'order' || editOrder != null} name={first} products={products} editing={editOrder != null && items[editOrder]?.k === 'newOrder' ? (items[editOrder] as Extract<Item, { k: 'newOrder' }>) : null}
            onClose={() => { close(); setEditOrder(null); }}
            onSend={(lines, pay) => { if (editOrder != null) { patch(editOrder, it => (it.k === 'newOrder' ? { ...it, lines, pay } : it)); Toast.info('Order updated. Sample chat, nothing was sent.'); } else post({ k: 'newOrder', lines, pay }); }} />
          <OrderDetailSheet visible={openOrder != null} name={first} lines={openOrder != null && items[openOrder]?.k === 'newOrder' ? (items[openOrder] as Extract<Item, { k: 'newOrder' }>).lines : []} pay={openOrder != null && items[openOrder]?.k === 'newOrder' ? (items[openOrder] as Extract<Item, { k: 'newOrder' }>).pay : ''}
            onClose={() => setOpenOrder(null)} onEdit={() => { const n = openOrder; setOpenOrder(null); setTimeout(() => setEditOrder(n), 350); }} />
          <ShareOfferSheet visible={!!shareOffer} offer={shareOffer} shopName={SHOP.name} customerName={first} onClose={() => setShareOffer(null)} />
          <ArrangeCallSheet visible={sheet === 'call' || resched != null} name={first} products={products} reschedule={resched != null && items[resched]?.k === 'call' ? (items[resched] as Extract<Item, { k: 'call' }>).plan : null}
            onClose={() => { close(); setResched(null); }}
            onDone={plan => { if (resched != null) { patch(resched, it => (it.k === 'call' ? { ...it, plan } : it)); Toast.info('New time sent. Sample chat, nothing was sent.'); } else if (plan.when) post({ k: 'call', plan }); else Toast.info('Sample chat. No call was placed.'); }} />
          <SavedRepliesSheet visible={sheet === 'replies'} replies={replies} customerName={first} shopName={SHOP.name} onClose={close} onPick={setText} />
        </>
      ) : null}
    </View>
  );
}

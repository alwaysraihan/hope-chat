/**
 * HopeChat 2.0 shccart / shccartempty / shccartshared / shcrevoke / shcrevoked.
 * Route `ShopCart` params: { shopId?: string }. Cart data is adapter-only (shopChat.ts).
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShoppingBag, ShieldCheck, Store } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Card, EmptyState, NavHeader, type } from '../ui';
import { Toast } from '../components/Toast';
import CartLineRow from '../components/shop/CartLineRow';
import { ShopSheet, TextLink, tk } from '../components/shop/shared';
import {
  cartCount, clearCart, getAccess, groupByShop, offerSavingBdt, removeFromCart, revokeAccess, subtotal, updateQty, useShopStore,
} from '../services/v2/shopChat';

export default function ShopCartScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { cart } = useShopStore();
  const [revokeFor, setRevokeFor] = useState<string | null>(null);
  const [undoClear, setUndoClear] = useState<(() => void) | null>(null);
  const [note, setNote] = useState('Removed');
  const groups = groupByShop(cart);

  const clear = () => { setNote('Cart cleared'); setUndoClear(() => clearCart()); };
  const remove = (key: string) => {
    const undo = removeFromCart(key);
    setNote('Item removed');
    setUndoClear(() => undo);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={cart.length ? `Cart · ${cartCount(cart)} item${cartCount(cart) === 1 ? '' : 's'}` : 'Cart'} onBack={() => nav.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}>
        {cart.length === 0 ? (
          <EmptyState icon={<ShoppingBag size={44} color={c.textTertiary} />} title="Your cart is empty"
            body="When a shop sends you a product in chat, tap Add to cart and it waits here, grouped by shop. Shops can’t see your cart unless you allow it."
            action={<Button title="Back to chats" onPress={() => nav.goBack()} />} />
        ) : (
          <>
            <View style={{ alignItems: 'flex-end', paddingHorizontal: 18 }}><TextLink label="Clear cart" danger onPress={clear} /></View>
            {groups.map(g => {
              const access = getAccess(g.shopId);
              const shared = access.state === 'accepted';
              return (
                <View key={g.shopId}>
                  {shared ? (
                    <Card style={{ marginHorizontal: 14, marginBottom: 12, marginTop: 8, gap: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' }}><ShieldCheck size={20} color="#fff" /></View>
                        <View style={{ flex: 1 }}>
                          <Text style={[type.rowTitle, { color: c.textPrimary }]}>{g.shopName} can help with your cart</Text>
                          <Text style={[type.sub, { color: c.textSecondary }]}>They can add and remove items from their own shop only.</Text>
                        </View>
                      </View>
                      <Button size="md" variant="secondary" title="Stop sharing" onPress={() => setRevokeFor(g.shopId)} />
                    </Card>
                  ) : null}
                  <Card style={{ marginHorizontal: 14, marginTop: shared ? 0 : 8, marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 6, borderBottomWidth: 0.5, borderBottomColor: c.hairline }}>
                      <Store size={18} color={c.textPrimary} />
                      <Text style={[type.rowTitle, { color: c.textPrimary, flex: 1 }]} numberOfLines={1}>{g.shopName}</Text>
                      <Text style={[type.caption, { color: c.textSecondary }]}>1 parcel</Text>
                    </View>
                    {g.lines.map(l => <CartLineRow key={l.key} line={l} onQty={q => updateQty(l.key, q)} onRemove={() => remove(l.key)} />)}
                    <View style={{ borderTopWidth: 1, borderTopColor: c.hairline, paddingTop: 10, gap: 4 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={[type.sub, { color: c.textSecondary }]}>Items ({cartCount(g.lines)})</Text><Text style={[type.sub, { color: c.textPrimary }]}>{tk(subtotal(g.lines) + offerSavingBdt(g.lines))}</Text>
                      </View>
                      {offerSavingBdt(g.lines) > 0 ? (
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={[type.sub, { color: c.textSecondary }]}>Offer</Text><Text style={[type.sub, { color: c.success, fontWeight: '600' }]}>− {tk(offerSavingBdt(g.lines))}</Text>
                        </View>
                      ) : null}
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ fontWeight: '800', fontSize: 17, color: c.textPrimary }}>Total</Text><Text style={{ fontWeight: '800', fontSize: 17, color: c.textPrimary }}>{tk(subtotal(g.lines))}</Text>
                      </View>
                      <Text style={[type.caption, { color: c.textSecondary }]}>Delivery is added at checkout. Each shop charges it on its own.</Text>
                    </View>
                    <Button style={{ marginTop: 12 }} title={`Checkout · ${tk(subtotal(g.lines))}`} onPress={() => nav.navigate('ShopCheckout', { shopId: g.shopId })} />
                  </Card>
                </View>
              );
            })}
            <Text style={[type.caption, { color: c.textSecondary, textAlign: 'center', marginHorizontal: 30 }]}>Each shop ships its own parcel. You pay and track each one separately.</Text>
          </>
        )}
      </ScrollView>
      {undoClear ? (
        <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 16, borderRadius: 16, backgroundColor: c.textPrimary, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 4 }}>
          <Text style={{ flex: 1, color: c.white, fontWeight: '600' }}>{note}</Text>
          <Pressable onPress={() => { undoClear(); setUndoClear(null); }} accessibilityRole="button" style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
            <Text style={{ color: c.primary, fontWeight: '700' }}>Undo</Text>
          </Pressable>
        </View>
      ) : null}
      <ShopSheet visible={!!revokeFor} title="Stop sharing your cart?" onClose={() => setRevokeFor(null)}
        footer={<><Button variant="danger" title="Stop sharing" onPress={() => { revokeAccess(revokeFor!); setRevokeFor(null); Toast.show(`Sharing stopped. ${groups.find(x => x.shopId === revokeFor)?.shopName ?? 'The shop'} can’t see your cart.`, 'info'); }} /><Button variant="secondary" title="Keep sharing" onPress={() => setRevokeFor(null)} /></>}>
        <Text style={[type.body, { color: c.textPrimary }]}>{groups.find(x => x.shopId === revokeFor)?.shopName ?? 'The shop'} will no longer see or change your cart. Items they added stay in your cart until you remove them. You can let them help again later.</Text>
      </ShopSheet>
    </View>
  );
}

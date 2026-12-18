/**
 * HopeChat 2.0 shscartview / shscartpending / shscartdeclined: the seller's view of a customer's shared cart.
 * Route `SellerCartView` params: { shopId: string; customerName: string }.
 * Sees only this shop's lines, and only after the customer accepted. Every change posts a note to the chat with Undo.
 */
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Lock } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Card, EmptyState, NavHeader, type } from '../ui';
import { Toast } from '../components/Toast';
import CartLineRow from '../components/shop/CartLineRow';
import { TextLink, tk } from '../components/shop/shared';
import ProductPickerSheet from '../components/shop/ProductPickerSheet';
import { useShopCatalogue } from '../components/shop/useShopCatalogue';
import { getAccess, removeFromCart, requestAccess, sellerAddLine, subtotal, updateQty, useShopStore, type ShopProduct } from '../services/v2/shopChat';

export default function SellerCartViewScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const { params } = useRoute<any>();
  const shopId: string = params?.shopId; const name: string = params?.customerName ?? 'Customer';
  const { cart } = useShopStore();
  const { products } = useShopCatalogue();
  const [note, setNote] = useState<{ text: string; undo: () => void } | null>(null);
  const [pick, setPick] = useState(false);
  const access = getAccess(shopId);
  const lines = cart.filter(l => l.product.shopId === shopId);
  const head = <NavHeader title={`${name}'s cart`} onBack={() => nav.goBack()} />;

  if (access.state !== 'accepted') {
    const wait = access.state === 'declined' && (access.askAgainAt ?? 0) > Date.now();
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>{head}
        <EmptyState icon={<Lock size={44} color={c.textTertiary} />}
          title={access.state === 'pending' ? `Waiting for ${name}` : access.state === 'declined' ? 'That’s okay' : `Ask to see ${name}'s cart`}
          body={access.state === 'pending' ? 'Nothing in their cart is visible until they accept. You can keep chatting. The request expires in 48 hours. You can keep chatting.'
            : access.state === 'declined' ? `${name}'s cart stays private. You can ask again after 7 days.`
            : 'They choose what to share. You see only items from your shop and can add or remove your own items.'}
          action={access.state === 'pending' ? undefined : <Button title="Send request" disabled={wait} onPress={() => { const r = requestAccess(shopId); if (!r.ok) Toast.show('You can ask again later.', 'info'); }} />} />
      </View>
    );
  }
  const add = (p: ShopProduct) => { const undo = sellerAddLine(p); if (undo) setNote({ text: `Added ${p.title} · posted to chat`, undo }); };
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>{head}
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
        <Text style={[type.sub, { color: c.textSecondary }]}>Only your shop’s items are shown. {name} can stop sharing at any time. Every change is posted in your chat with {name}.</Text>
        {lines.length === 0 ? <EmptyState title="No items from your shop" /> : (
          <Card>
            {lines.map(l => <CartLineRow key={l.key} line={l} onQty={q => updateQty(l.key, q)} onRemove={() => { const undo = removeFromCart(l.key); setNote({ text: `Removed ${l.product.title} · posted to chat`, undo }); }} />)}
            <Text style={{ fontWeight: '800', color: c.textPrimary, marginTop: 6 }}>Subtotal {tk(subtotal(lines))}</Text>
          </Card>
        )}
        {note ? <View><Text style={[type.sub, { color: c.textPrimary }]}>{note.text}</Text><TextLink label="Undo" onPress={() => { note.undo(); setNote(null); }} /></View> : null}
        <Button variant="secondary" title={`Add a product to ${name}’s cart`} onPress={() => setPick(true)} />
      </ScrollView>
      <ProductPickerSheet visible={pick} products={products} onClose={() => setPick(false)} onSend={picked => picked.forEach(add)} />
    </View>
  );
}

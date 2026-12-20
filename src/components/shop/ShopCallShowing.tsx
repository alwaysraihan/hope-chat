import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight, ShoppingBag } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tk } from './shared';

export type CallProduct = { id: string; title: string; priceBdt: number };

/**
 * shscalllive: the seller's product strip on top of the normal LiveKit video call (VideoCallScreen).
 * It does not own a call. Stop showing hides it, and "Products" brings it back.
 * MOCK(backend): the card is not yet sent to the customer's screen (needs a LiveKit data message
 * plus a customer-side card), so the strip says plainly that only the seller sees it for now.
 */
export default function ShopCallShowing({ customerName, products, bottomOffset = 250 }: { customerName: string; products: CallProduct[]; bottomOffset?: number }) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [on, setOn] = useState(products.length > 0);
  if (!products.length) return null;
  const p = products[i % products.length];
  const bottom = bottomOffset + Math.max(0, insets.bottom - 20);
  if (!on) {
    return (
      <Pressable onPress={() => setOn(true)} accessibilityRole="button" accessibilityLabel="Show products again"
        style={{ position: 'absolute', alignSelf: 'center', bottom, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, borderRadius: 22, backgroundColor: 'rgba(18,18,22,0.78)' }}>
        <ShoppingBag size={18} color="#fff" />
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14.5 }}>Products ({products.length})</Text>
      </Pressable>
    );
  }
  return (
    <View accessibilityViewIsModal={false} style={{ position: 'absolute', left: 12, right: 12, bottom, borderRadius: 22, backgroundColor: 'rgba(18,18,22,0.82)', padding: 12 }}>
      <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12.5, paddingHorizontal: 4, paddingBottom: 8 }} accessibilityLiveRegion="polite">
        Product list for {customerName} · {(i % products.length) + 1} of {products.length}. Only you see this for now.
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}>
          <ShoppingBag size={24} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }} numberOfLines={2}>{p.title}</Text>
          <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>{tk(p.priceBdt)}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        <Pressable onPress={() => setOn(false)} accessibilityRole="button" accessibilityLabel="Stop showing products"
          style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Stop showing</Text>
        </Pressable>
        {products.length > 1 ? (
          <Pressable onPress={() => setI(n => (n + 1) % products.length)} accessibilityRole="button" accessibilityLabel="Next product"
            style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: '#D62A68', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>Next product</Text>
            <ChevronRight size={18} color="#fff" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

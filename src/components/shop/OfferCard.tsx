import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gift } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Pill, radius, type } from '../../ui';
import { offerExpired, offerTotals, type ShopOffer } from '../../services/v2/shopChat';
import { tk } from './shared';

/** shcoffer / shsoffersent: tapping puts it in the cart, not checkout. */
export default function OfferCard({ offer, perspective = 'customer', onClaim }: { offer: ShopOffer; perspective?: 'customer' | 'seller'; onClaim?: () => void }) {
  const c = useColors();
  const t = offerTotals(offer);
  const expired = offerExpired(offer);
  const date = new Date(offer.expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const body = (
    <View style={{ width: 262, borderRadius: radius.card, backgroundColor: c.cardBg, borderWidth: 1, borderColor: c.hairline, padding: 14, gap: 6, opacity: expired ? 0.6 : 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Gift size={18} color={c.primaryStrong} />
        <Text style={[type.rowTitle, { color: c.textPrimary, flex: 1 }]}>{perspective === 'customer' ? 'Offer made for you' : 'Offer sent'}</Text>
        {expired ? <Pill label="Ended" tone="danger" /> : null}
      </View>
      {offer.items.map(i => <Text key={i.productId} style={[type.sub, { color: c.textSecondary }]} numberOfLines={1}>{i.title} × {i.qty}</Text>)}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: c.textPrimary }}>{tk(t.total)}</Text>
        {t.saving > 0 ? <Text style={[type.caption, { color: c.textSecondary, textDecorationLine: 'line-through' }]}>{tk(t.regular)}</Text> : null}
        {t.saving > 0 ? <Pill label={`Save ${tk(t.saving)}`} tone="ok" /> : null}
      </View>
      <Text style={[type.caption, { color: c.textSecondary }]}>{expired ? 'This offer has ended.' : `Valid until ${date}`}</Text>
      {perspective === 'customer' && !expired ? (
        <View style={{ height: 42, borderRadius: 21, backgroundColor: c.primaryStrong, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Tap to add to your cart</Text>
        </View>
      ) : null}
      {!expired && perspective === 'customer' ? <Text style={[type.caption, { color: c.textSecondary, textAlign: 'center' }]}>Nothing is bought until you check out</Text> : null}
    </View>
  );
  return perspective === 'customer' && !expired && onClaim ? (
    <Pressable onPress={onClaim} accessibilityRole="button" accessibilityLabel={`Offer ${tk(t.total)}. Add to your cart`}>{body}</Pressable>
  ) : body;
}

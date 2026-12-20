import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Package } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { type } from '../../ui';
import { TextLink } from './shared';
import ProductCard from './ProductCard';
import { isInCart, type CartLine, type ShopProduct } from '../../services/v2/shopChat';

/** shccarousel: swipeable row, no auto-advance, an Add to cart on every card. */
export default function ProductCarousel({ products, cart, restock, onAdd, onNotify, onCall, onViewCart, readOnly }: {
  products: { product: ShopProduct; sentPriceBdt?: number }[]; cart: CartLine[]; restock: string[];
  onAdd: (p: ShopProduct) => void; onNotify?: (p: ShopProduct, on: boolean) => void; onCall?: (p: ShopProduct) => void;
  onViewCart?: () => void; readOnly?: boolean;
}) {
  const c = useColors();
  return (
    <View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10, paddingVertical: 4, alignItems: 'flex-start' }} accessibilityLabel={`${products.length} products, swipe to see more`}>
      {products.map(({ product, sentPriceBdt }) => (
        <ProductCard key={product.id} product={product} sentPriceBdt={sentPriceBdt} inCart={isInCart(cart, product.id)}
          notifyOn={restock.includes(product.id)} width={178} onAdd={onAdd} onNotify={onNotify} onViewCart={onViewCart} readOnly={readOnly} />
      ))}
    </ScrollView>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 }}>
      <Package size={14} color={c.textSecondary} />
      <Text style={[type.caption, { color: c.textSecondary }]}>{products.length} products · swipe to see all</Text>
    </View>
    {onCall && !readOnly && products[0] ? <TextLink label="Call about these" onPress={() => onCall(products[0].product)} /> : null}
    </View>
  );
}

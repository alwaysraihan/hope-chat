jest.mock('../../../config/env', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../../hoppiService', () => ({ fetchSellerProducts: jest.fn(async () => []), formatHoppiPrice: jest.fn() }));

import {
  addLine, setQty, removeLine, subtotal, offerSavingBdt, groupByShop, cartCount, deliveryFeeBdt, orderTotal,
  checkCard, offerTotals, offerItemError, offerExpired, fillReply, isShopChat, sellerBucket, returnDeadline, DAY_MS,
  addToCart, getState, __resetForTests, requestAccess, respondAccess, placeOrder, refundOrder, payMethods, type ShopProduct, type ShopOrder,
} from '../shopChat';

const P = (o: Partial<ShopProduct> = {}): ShopProduct => ({ id: 'a', shopId: 's1', shopName: 'S1', title: 'A', priceBdt: 100, stock: 3, ...o });

describe('cart maths', () => {
  it('merges the same product and variant, caps at stock', () => {
    let l = addLine([], P()).lines;
    l = addLine(l, P()).lines; l = addLine(l, P()).lines;
    expect(l).toHaveLength(1); expect(l[0].qty).toBe(3);
    expect(addLine(l, P()).added).toBe(false);
    expect(addLine(l, P(), { variant: 'Red' }).lines).toHaveLength(2);
  });
  it('refuses sold-out products', () => expect(addLine([], P({ stock: 0 })).added).toBe(false));
  it('sets qty, removes at 0, totals and groups by shop', () => {
    let l = addLine([], P({ stock: 9 })).lines;
    l = addLine(l, P({ id: 'b', shopId: 's2', shopName: 'S2', priceBdt: 50 })).lines;
    l = setQty(l, 'a::', 4);
    expect(subtotal(l)).toBe(450); expect(cartCount(l)).toBe(5);
    expect(groupByShop(l).map(g => g.shopId)).toEqual(['s1', 's2']);
    expect(removeLine(setQty(l, 'a::', 0), 'b::')).toHaveLength(0);
  });
  it('offer lines show the saving', () => {
    const l = addLine([], P(), { offerPriceBdt: 80, qty: 2 }).lines;
    expect(subtotal(l)).toBe(160); expect(offerSavingBdt(l)).toBe(40);
  });
});

describe('delivery and totals', () => {
  it('per district when enabled, unknown when no district', () => {
    expect(deliveryFeeBdt('Dhaka', true)).toBe(60); expect(deliveryFeeBdt('Sylhet', true)).toBe(120); expect(deliveryFeeBdt('', true)).toBeNull();
  });
  it('total is items plus delivery, null fee adds nothing', () => {
    const l = addLine([], P()).lines;
    expect(orderTotal(l, 60)).toBe(160); expect(orderTotal(l, null)).toBe(100);
  });
});

describe('cards and offers', () => {
  it('detects price change and out of stock', () => {
    expect(checkCard(100, { priceBdt: 100, stock: 2 })).toBe('same');
    expect(checkCard(100, { priceBdt: 120, stock: 2 })).toBe('changed');
    expect(checkCard(100, { priceBdt: 100, stock: 0 })).toBe('out');
  });
  it('offer totals, bundle price and quantity error', () => {
    const o = { id: 'o', expiresAt: Date.now() + DAY_MS, items: [{ productId: 'a', title: 'A', qty: 2, offerUnitBdt: 80, regularUnitBdt: 100, stock: 5 }] };
    expect(offerTotals(o)).toEqual({ regular: 200, total: 160, saving: 40 });
    expect(offerTotals({ ...o, bundleBdt: 150 }).saving).toBe(50);
    expect(offerItemError({ qty: 6, stock: 5 })).toMatch(/Only 5/); expect(offerItemError({ qty: 2, stock: 5 })).toBeNull();
    expect(offerExpired({ ...o, expiresAt: 1 })).toBe(true);
  });
  it('fills placeholders', () => expect(fillReply('Hi {name} from {shop}', { name: 'Ana', shop: 'X' })).toBe('Hi Ana from X'));
  it('isShopChat', () => { expect(isShopChat({ type: 'shop' })).toBe(true); expect(isShopChat({ type: 'dm' })).toBe(false); expect(isShopChat(null)).toBe(false); });
  it('seller buckets and return deadline', () => {
    expect(sellerBucket({ status: 'placed' } as ShopOrder)).toBe('confirm'); expect(sellerBucket({ status: 'refund_requested' } as ShopOrder)).toBe('refund');
    expect(returnDeadline(0)).toBe(2 * DAY_MS);
  });
});

describe('store (mocks on in jest __DEV__)', () => {
  beforeEach(() => __resetForTests());
  it('add then undo restores the cart', () => {
    const before = getState().cart; const r = addToCart(P({ id: 'z' }));
    expect(r.ok).toBe(true); expect(getState().cart).toHaveLength(before.length + 1);
    r.undo!(); expect(getState().cart).toEqual(before);
  });
  it('decline pauses asking for 7 days', () => {
    requestAccess('s1'); respondAccess('s1', false);
    expect(requestAccess('s1').ok).toBe(false);
  });
  it('online methods are never faked; cart kept; refund capped', () => {
    const n = getState().cart.length;
    const shop = getState().cart[0].product.shopId;
    expect(placeOrder(shop, 'bkash', { name: 'A', district: 'Dhaka' })).toEqual({ ok: false, failure: 'NOT_CONNECTED' });
    expect(getState().cart).toHaveLength(n);
    const r = placeOrder(shop, 'cod', { name: 'A', district: 'Dhaka' });
    expect(r.ok).toBe(true); expect(getState().cart).toHaveLength(0);
    expect(refundOrder('HP-4830', 999999)).toBe(false);
  });
  it('payment order puts COD first then bKash, Nagad, card, balance', () => {
    expect(payMethods(500, 100).map(m => m.id)).toEqual(['cod', 'bkash', 'nagad', 'card', 'balance']);
    expect(payMethods(50, 100)[4].disabled).toBe(true);
  });
});

describe('offer link', () => {
  const { createOfferLink, revokeOfferLink, isOfferLinkRevoked, OFFER_LINK_MAX_USES } = require('../shopChat');
  const offer = { id: 'o1', items: [{ productId: 'p1', title: 'a', qty: 1, offerUnitBdt: 1, regularUnitBdt: 2, stock: 3 }], expiresAt: Date.now() + 86_400_000 };
  it('stops after 5 uses and ends with the offer', () => {
    const l = createOfferLink(offer, 'anyone');
    expect(l.maxUses).toBe(OFFER_LINK_MAX_USES);
    expect(l.expiresAt).toBe(offer.expiresAt);
  });
  it('is refused for an ended offer', () => {
    expect(createOfferLink({ ...offer, expiresAt: Date.now() - 1 }, 'anyone')).toBeNull();
  });
  it('can be turned off', () => {
    const l = createOfferLink(offer, 'customer');
    expect(revokeOfferLink(l.code)).toBe(true);
    expect(isOfferLinkRevoked(l.code)).toBe(true);
  });
});

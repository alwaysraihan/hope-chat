import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../config/env';
import { V2_MOCKS_ENABLED } from './mockFlag';
import {
  fetchSellerProducts, formatHoppiPrice, type HoppiProduct,
} from '../hoppiService';

/**
 * HopeChat 2.0 Phase 7: shop in chat (customer `shc*`, seller `shs*`).
 * Real today: Hoppi catalogue (hoppiService) and the wallet balance. Everything else
 * (cart writes, cart access, orders, offers, tracking, returns, saved replies) is
 * adapter-only and empty when mocks are off. Never any payment credentials here.
 */

/** Unconfirmed: ask the owner. Cash on delivery as a payment option. */
export const COD_ENABLED: boolean = V2_MOCKS_ENABLED;
/** Unconfirmed: ask the owner. Delivery fee by district (otherwise one fee set by the shop). */
export const DISTRICT_DELIVERY_ENABLED: boolean = V2_MOCKS_ENABLED;

/** Shopping appears only in shop chats (conversation type `shop`, backend guide section 16). */
export function isShopChat(conversation: any): boolean {
  return !!conversation && (conversation.type === 'shop' || conversation.chatType === 'shop' || conversation.isShop === true);
}

/* ───────── Types ───────── */

export type ShopProduct = {
  id: string; shopId: string; shopName: string; title: string;
  priceBdt: number; oldPriceBdt?: number; imageUrl?: string | null;
  /** Units left. 0 = sold out. */
  stock: number; variants?: string[];
};
export type CartLine = {
  key: string; product: ShopProduct; variant?: string; qty: number;
  addedBy: 'customer' | 'seller'; /** Special unit price from an offer. */ offerPriceBdt?: number;
};
export type PayMethod = 'cod' | 'bkash' | 'nagad' | 'card' | 'balance';
export type OrderStatus = 'placed' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'refund_requested' | 'refunded' | 'cancelled';
export type ShopOrder = {
  id: string; shopId: string; shopName: string; customerName: string;
  items: { title: string; qty: number; unitBdt: number; imageUrl?: string | null }[];
  deliveryBdt: number | null; totalBdt: number; method: PayMethod; paid: boolean;
  status: OrderStatus; timeline: { status: OrderStatus; at: number }[];
  courier?: string; trackingNo?: string; riderPhone?: string;
};
export type CartAccess = { state: 'none' | 'pending' | 'accepted' | 'declined'; scope?: 'order' | 'always'; askAgainAt?: number };
export type OfferItem = { productId: string; title: string; qty: number; offerUnitBdt: number; regularUnitBdt: number; stock: number };
export type ShopOffer = { id: string; items: OfferItem[]; bundleBdt?: number; expiresAt: number };
export type SavedReply = { id: string; shortcut: string; text: string; productId?: string };
export type InboxStage = 'new' | 'asked' | 'ordered' | 'paid' | 'shipped';
export type InboxChat = { chatId: string; customerName: string; lastMessage: string; at: number; stage: InboxStage; unread: number };

/* ───────── Pure helpers (tested) ───────── */

export const DAY_MS = 86_400_000;
export const unitPrice = (l: CartLine) => l.offerPriceBdt ?? l.product.priceBdt;
export const lineTotal = (l: CartLine) => unitPrice(l) * l.qty;
export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.qty, 0);
export const subtotal = (lines: CartLine[]) => lines.reduce((s, l) => s + lineTotal(l), 0);
export const offerSavingBdt = (lines: CartLine[]) =>
  lines.reduce((s, l) => s + (l.offerPriceBdt != null ? (l.product.priceBdt - l.offerPriceBdt) * l.qty : 0), 0);

export function groupByShop(lines: CartLine[]): { shopId: string; shopName: string; lines: CartLine[] }[] {
  const out: { shopId: string; shopName: string; lines: CartLine[] }[] = [];
  for (const l of lines) {
    let g = out.find(x => x.shopId === l.product.shopId);
    if (!g) out.push((g = { shopId: l.product.shopId, shopName: l.product.shopName, lines: [] }));
    g.lines.push(l);
  }
  return out;
}

const lineKey = (p: string, v?: string) => `${p}::${v ?? ''}`;

/** Add one unit; merges the same product+variant and never goes above stock. */
export function addLine(lines: CartLine[], p: ShopProduct, opts: { variant?: string; addedBy?: 'customer' | 'seller'; qty?: number; offerPriceBdt?: number } = {}): { lines: CartLine[]; added: boolean } {
  if (p.stock <= 0) return { lines, added: false };
  const key = lineKey(p.id, opts.variant);
  const qty = opts.qty ?? 1;
  const ex = lines.find(l => l.key === key);
  if (ex) {
    const next = Math.min(p.stock, ex.qty + qty);
    if (next === ex.qty) return { lines, added: false };
    return { lines: lines.map(l => (l.key === key ? { ...l, qty: next } : l)), added: true };
  }
  return { lines: [...lines, { key, product: p, variant: opts.variant, qty: Math.min(p.stock, qty), addedBy: opts.addedBy ?? 'customer', offerPriceBdt: opts.offerPriceBdt }], added: true };
}
export function setQty(lines: CartLine[], key: string, qty: number): CartLine[] {
  if (qty <= 0) return lines.filter(l => l.key !== key);
  return lines.map(l => (l.key === key ? { ...l, qty: Math.min(l.product.stock || qty, qty) } : l));
}
export const removeLine = (lines: CartLine[], key: string) => lines.filter(l => l.key !== key);
export const isInCart = (lines: CartLine[], productId: string) => lines.some(l => l.product.id === productId);

/** Per-district fees are unconfirmed (see DISTRICT_DELIVERY_ENABLED). Null = the shop sets it. */
// MOCK(backend): Hoppi delivery zones from POST /orders pricing; sample fees only.
export function deliveryFeeBdt(district: string, enabled: boolean = DISTRICT_DELIVERY_ENABLED): number | null {
  if (!enabled) return V2_MOCKS_ENABLED ? 100 : null;
  return /^dhaka$/i.test(district.trim()) ? 60 : district.trim() ? 120 : null;
}
export function orderTotal(lines: CartLine[], fee: number | null) {
  return subtotal(lines) + (fee ?? 0);
}

export type PriceCheck = 'same' | 'changed' | 'out';
/** The card keeps the price it was sent with; compare with live price/stock on render (shcprice, shcoos). */
export function checkCard(sentPriceBdt: number, live: { priceBdt: number; stock: number }): PriceCheck {
  if (live.stock <= 0) return 'out';
  return live.priceBdt !== sentPriceBdt ? 'changed' : 'same';
}

export function offerTotals(o: ShopOffer) {
  const regular = o.items.reduce((s, i) => s + i.regularUnitBdt * i.qty, 0);
  const sum = o.items.reduce((s, i) => s + i.offerUnitBdt * i.qty, 0);
  const total = o.bundleBdt ?? sum;
  return { regular, total, saving: Math.max(0, regular - total) };
}
export function offerItemError(i: { qty: number; stock: number }): string | null {
  if (i.qty < 1) return 'Quantity must be at least 1.';
  if (i.qty > i.stock) return `Only ${i.stock} in stock. Lower the quantity to ${i.stock} or less.`;
  return null;
}
export const offerExpired = (o: ShopOffer, now = Date.now()) => o.expiresAt <= now;

export function fillReply(text: string, vars: { name: string; shop: string }) {
  return text.replace(/\{name\}/g, vars.name).replace(/\{shop\}/g, vars.shop);
}

export const ORDER_STEPS: OrderStatus[] = ['placed', 'confirmed', 'packed', 'shipped', 'delivered'];
export function sellerBucket(o: ShopOrder): 'confirm' | 'ship' | 'way' | 'done' | 'refund' {
  switch (o.status) {
    case 'placed': return 'confirm';
    case 'confirmed': case 'packed': return 'ship';
    case 'shipped': return 'way';
    case 'refund_requested': return 'refund';
    default: return 'done';
  }
}
export const returnDeadline = (requestedAt: number) => requestedAt + 2 * DAY_MS;

/* ───────── Payment methods ───────── */

/** Order: COD (if enabled) default, bKash, Nagad, card, HopeChat balance. */
export function payMethods(balanceBdt: number | null, totalBdt: number): { id: PayMethod; label: string; note: string; connected: boolean; disabled: boolean }[] {
  const list: { id: PayMethod; label: string; note: string; connected: boolean; disabled: boolean }[] = [];
  if (COD_ENABLED) list.push({ id: 'cod', label: 'Cash on delivery', note: 'Pay the rider when it arrives. Nothing up front.', connected: true, disabled: false });
  // MOCK(backend): Hoppi gateway for shop orders (backend guide section 16.1). Not connected, so never a fake success.
  for (const [id, label] of [['bkash', 'bKash'], ['nagad', 'Nagad'], ['card', 'Card']] as const) {
    list.push({ id, label, note: 'Not connected yet', connected: false, disabled: true });
  }
  const bal = balanceBdt == null ? 'Balance unavailable' : `Balance ৳${balanceBdt}`;
  list.push({ id: 'balance', label: 'HopeChat balance', note: balanceBdt != null && balanceBdt < totalBdt ? `${bal}. Top up to use it.` : bal, connected: V2_MOCKS_ENABLED, disabled: balanceBdt == null || balanceBdt < totalBdt || !V2_MOCKS_ENABLED });
  return list;
}

/**
 * GET /api/v1/wallet/balance (real). Despite its name, `balanceBdt` is USD cents
 * (walletService.getWalletBalanceBdt: legacyPaisaToUsdNumber(...) * 100), so convert to taka here.
 */
export async function fetchWalletBalanceBdt(token: string): Promise<number | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/wallet/balance`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const v = (await res.json().catch(() => null))?.responseObject?.balanceBdt;
    return typeof v === 'number' ? Math.floor((v / 100) * (require('../../utils/currency') as typeof import('../../utils/currency')).rateFromUSD('BDT')) : null;
  } catch { return null; }
}

/* ───────── Real catalogue (Hoppi) ───────── */

export function toShopProduct(p: HoppiProduct, shopId: string, shopName: string): ShopProduct {
  const price = p.simpleProduct?.salePrice ?? p.simpleProduct?.regularPrice ?? p.price ?? 0;
  const reg = p.simpleProduct?.regularPrice;
  return {
    id: p._id, shopId, shopName, title: p.title ?? p.name ?? 'Product', priceBdt: price,
    oldPriceBdt: reg && reg > price ? reg : undefined, imageUrl: p.images?.[0] ?? null,
    // Stock is not in HoppiProduct today; treat listed products as available.
    stock: 99,
  };
}
export async function getShopCatalogue(hoppiToken: string | null, sellerId: string | null, shopName: string): Promise<ShopProduct[]> {
  if (hoppiToken && sellerId) {
    const real = await fetchSellerProducts(hoppiToken, sellerId);
    if (real.length) return real.map(p => toShopProduct(p, sellerId, shopName));
  }
  return V2_MOCKS_ENABLED ? SAMPLE_PRODUCTS : [];
}
export { formatHoppiPrice };

/* ───────── Sample data (mocks only) ───────── */

const SHOP = { id: 'shop-1', name: 'Tangail Taat Ghar' };
// MOCK(backend): Hoppi GET /add-product/by-seller/:sellerId (stock and variants fields)
const SAMPLE_PRODUCTS: ShopProduct[] = V2_MOCKS_ENABLED ? [
  { id: 'p1', shopId: SHOP.id, shopName: SHOP.name, title: 'Jamdani saree, half silk', priceBdt: 4200, stock: 6, variants: ['Maroon', 'Green'] },
  { id: 'p2', shopId: SHOP.id, shopName: SHOP.name, title: 'Matching blouse piece', priceBdt: 650, stock: 12 },
  { id: 'p3', shopId: SHOP.id, shopName: SHOP.name, title: 'Gamcha set', priceBdt: 750, oldPriceBdt: 800, stock: 0 },
] : [];
export const sampleProducts = () => SAMPLE_PRODUCTS;

/* ───────── In-memory store (cart, access, orders, offers, replies) ───────── */

type State = {
  cart: CartLine[]; access: Record<string, CartAccess>; orders: ShopOrder[];
  offers: ShopOffer[]; replies: SavedReply[]; inbox: InboxChat[]; restock: string[];
};
const now0 = Date.now();
// MOCK(backend): Hoppi GET /cart?groupBy=shop, GET /orders, /api/v2/shop/cart-access, /offers, /replies, /inbox
const seed = (): State => V2_MOCKS_ENABLED ? {
  cart: [{ key: 'p1::Maroon', product: SAMPLE_PRODUCTS[0], variant: 'Maroon', qty: 1, addedBy: 'customer' }],
  access: {},
  orders: [{
    id: 'HP-4830', shopId: SHOP.id, shopName: SHOP.name, customerName: 'Tanvir Ahmed',
    items: [{ title: 'Jamdani saree, half silk', qty: 1, unitBdt: 4200 }], deliveryBdt: 100, totalBdt: 4300,
    method: 'cod', paid: false, status: 'shipped', courier: 'Pathao', trackingNo: 'PT-88213', riderPhone: '01700 000 000',
    timeline: [{ status: 'placed', at: now0 - 2 * DAY_MS }, { status: 'confirmed', at: now0 - 2 * DAY_MS + 3_600_000 }, { status: 'packed', at: now0 - DAY_MS }, { status: 'shipped', at: now0 - 3_600_000 }],
  }, {
    id: 'HP-4825', shopId: SHOP.id, shopName: SHOP.name, customerName: 'Sadia Islam',
    items: [{ title: 'Nakshi kantha', qty: 1, unitBdt: 3200 }], deliveryBdt: null, totalBdt: 3200, method: 'cod', paid: false, status: 'placed',
    timeline: [{ status: 'placed', at: now0 - 3_600_000 }],
  }],
  offers: [], restock: [],
  replies: [{ id: 'r1', shortcut: '/size', text: 'Hi {name}, this one is free size. - {shop}' }, { id: 'r2', shortcut: '/hello', text: 'Hi {name}, thanks for writing to {shop}.' }],
  inbox: [
    { chatId: 'c1', customerName: 'Tanvir Ahmed', lastMessage: 'Is this in stock?', at: now0 - 600_000, stage: 'asked', unread: 2 },
    { chatId: 'c2', customerName: 'Sadia Islam', lastMessage: 'Order placed', at: now0 - 3_600_000, stage: 'ordered', unread: 0 },
    { chatId: 'c3', customerName: 'Rafi Hasan', lastMessage: 'Hello', at: now0 - DAY_MS, stage: 'new', unread: 1 },
  ],
} : { cart: [], access: {}, orders: [], offers: [], replies: [], inbox: [], restock: [] };

let S: State = seed();
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => { S = { ...S, ...p }; listeners.forEach(l => l()); };
export const getState = () => S;
export const __resetForTests = () => { S = seed(); };
/** Re-render on any shop store change. */
export function useShopStore(): State {
  const [, bump] = useState(0);
  useEffect(() => { const l = () => bump(n => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return S;
}

/* Cart */
// MOCK(backend): Hoppi POST /cart/items { productId, variantId, qty }. Mocks off: nothing can be added.
export function addToCart(p: ShopProduct, variant?: string): { ok: boolean; reason?: 'unavailable' | 'out' | 'limit'; undo?: () => void } {
  if (!V2_MOCKS_ENABLED) return { ok: false, reason: 'unavailable' };
  if (p.stock <= 0) return { ok: false, reason: 'out' };
  const before = S.cart;
  const r = addLine(before, p, { variant });
  if (!r.added) return { ok: false, reason: 'limit' };
  set({ cart: r.lines });
  return { ok: true, undo: () => set({ cart: before }) };
}
export function updateQty(key: string, qty: number) { set({ cart: setQty(S.cart, key, qty) }); }
export function removeFromCart(key: string): () => void { const before = S.cart; set({ cart: removeLine(before, key) }); return () => set({ cart: before }); }
export function clearCart(): () => void { const before = S.cart; set({ cart: [] }); return () => set({ cart: before }); }

/* Restock reminder (shcoos) */
// MOCK(backend): POST /api/v2/shop/restock-reminders { productId }
export function setRestockReminder(productId: string, on: boolean) { set({ restock: on ? [...S.restock, productId] : S.restock.filter(x => x !== productId) }); }

/* Cart access */
export const getAccess = (shopId: string): CartAccess => S.access[shopId] ?? { state: 'none' };
// MOCK(backend): POST /api/v2/shop/cart-access/requests; /:id/accept { scope } | /decline; DELETE /:id
export function requestAccess(shopId: string) {
  const a = getAccess(shopId);
  if (a.state === 'declined' && (a.askAgainAt ?? 0) > Date.now()) return { ok: false as const, askAgainAt: a.askAgainAt };
  set({ access: { ...S.access, [shopId]: { state: 'pending' } } });
  return { ok: true as const };
}
export function respondAccess(shopId: string, accept: boolean, scope: 'order' | 'always' = 'order') {
  set({ access: { ...S.access, [shopId]: accept ? { state: 'accepted', scope } : { state: 'declined', askAgainAt: Date.now() + 7 * DAY_MS } } });
}
export function revokeAccess(shopId: string) { set({ access: { ...S.access, [shopId]: { state: 'none' } } }); }
/** Seller edits: only that shop's lines, tagged addedBy seller. Returns Undo. */
export function sellerAddLine(p: ShopProduct): (() => void) | null {
  if (getAccess(p.shopId).state !== 'accepted') return null;
  const before = S.cart; const r = addLine(before, p, { addedBy: 'seller' });
  if (!r.added) return null; set({ cart: r.lines }); return () => set({ cart: before });
}

/* Offers */
// MOCK(backend): POST /api/v2/shop/offers, DELETE /offers/:id; claim is POST /offers/:code/claim
export function createOffer(items: OfferItem[], bundleBdt: number | undefined, expiresAt: number): ShopOffer | null {
  if (!items.length || items.some(i => offerItemError(i))) return null;
  const o: ShopOffer = { id: `o${S.offers.length + 1}`, items, bundleBdt, expiresAt };
  set({ offers: [...S.offers, o] }); return o;
}
/* Offer link for sharing outside HopeChat (shsshare) */
export const OFFER_LINK_MAX_USES = 5;
export type OfferLinkAudience = 'anyone' | 'customer';
export type OfferLink = { code: string; url: string; maxUses: number; expiresAt: number; audience: OfferLinkAudience };
const revokedLinks = new Set<string>();
// MOCK(backend): POST /api/v2/shop/offers/:id/links { audience, maxUses: 5 } -> { code, url, expiresAt }. Sample link only; it opens nothing.
export function createOfferLink(o: ShopOffer, audience: OfferLinkAudience): OfferLink | null {
  if (!V2_MOCKS_ENABLED || offerExpired(o)) return null;
  const code = `${o.id}-${Math.abs(o.items.reduce((h, i) => (h * 31 + i.productId.length + i.qty) | 0, o.expiresAt % 9973)).toString(36)}`;
  return { code, url: `https://hoppi.live/o/${code}`, maxUses: OFFER_LINK_MAX_USES, expiresAt: o.expiresAt, audience };
}
// MOCK(backend): DELETE /api/v2/shop/offers/:id/links/:code
export function revokeOfferLink(code: string): boolean {
  if (!V2_MOCKS_ENABLED) return false;
  revokedLinks.add(code); return true;
}
export const isOfferLinkRevoked = (code: string) => revokedLinks.has(code);

/** Tap the offer card: offer price goes to the cart (not checkout). */
export function claimOffer(o: ShopOffer, shop: { id: string; name: string }): boolean {
  if (!V2_MOCKS_ENABLED || offerExpired(o)) return false;
  let lines = S.cart;
  const n = o.items.reduce((s, i) => s + i.qty, 0);
  for (const i of o.items) {
    const p: ShopProduct = { id: i.productId, shopId: shop.id, shopName: shop.name, title: i.title, priceBdt: i.regularUnitBdt, stock: i.stock };
    const unit = o.bundleBdt != null ? Math.round(o.bundleBdt / Math.max(1, n)) : i.offerUnitBdt;
    lines = addLine(lines, p, { qty: i.qty, offerPriceBdt: unit, addedBy: 'seller' }).lines;
  }
  set({ cart: lines }); return true;
}

/* Orders */
export type PlaceResult = { ok: true; orderId: string } | { ok: false; failure: 'NOT_CONNECTED' | 'INSUFFICIENT_FUNDS' | 'CANCELLED' | 'TIMEOUT' | 'GATEWAY_ERROR' };
// MOCK(backend): Hoppi POST /orders { address, deliveryZone, paymentMethod, shopIds }; wallet POST /api/v1/wallet/shop/spend
// COD and balance only succeed with mocks on; bKash/Nagad/card are never faked. The cart is kept on failure.
export function placeOrder(shopId: string, method: PayMethod, address: { name: string; district: string }): PlaceResult {
  if (!V2_MOCKS_ENABLED || method === 'bkash' || method === 'nagad' || method === 'card') return { ok: false, failure: 'NOT_CONNECTED' };
  if (method === 'cod' && !COD_ENABLED) return { ok: false, failure: 'NOT_CONNECTED' };
  const lines = S.cart.filter(l => l.product.shopId === shopId);
  if (!lines.length) return { ok: false, failure: 'NOT_CONNECTED' };
  const fee = deliveryFeeBdt(address.district);
  const id = `HP-${4831 + S.orders.length}`;
  const o: ShopOrder = {
    id, shopId, shopName: lines[0].product.shopName, customerName: address.name || 'You',
    items: lines.map(l => ({ title: l.product.title + (l.variant ? ` (${l.variant})` : ''), qty: l.qty, unitBdt: unitPrice(l), imageUrl: l.product.imageUrl })),
    deliveryBdt: fee, totalBdt: orderTotal(lines, fee), method, paid: method === 'balance', status: 'placed', timeline: [{ status: 'placed', at: Date.now() }],
  };
  set({ orders: [o, ...S.orders], cart: S.cart.filter(l => l.product.shopId !== shopId) });
  return { ok: true, orderId: id };
}
export const getOrder = (id?: string) => S.orders.find(o => o.id === id);
const NEXT: Partial<Record<OrderStatus, OrderStatus>> = { placed: 'confirmed', confirmed: 'packed', packed: 'shipped', shipped: 'delivered' };
// MOCK(backend): seller order actions post an order_update card via POST /api/v2/shop/order-events
export function advanceOrder(id: string, extra: Partial<ShopOrder> = {}) {
  set({ orders: S.orders.map(o => { const n = NEXT[o.status]; return o.id === id && n ? { ...o, ...extra, status: n, paid: n === 'delivered' ? true : o.paid, timeline: [...o.timeline, { status: n, at: Date.now() }] } : o; }) });
}
// MOCK(backend): Hoppi POST /orders/:id/returns { itemId, reason, photoUrls[], refundTo }
export function submitReturn(id: string, _reason: string, _refundTo: 'ORIGINAL' | 'BALANCE') {
  set({ orders: S.orders.map(o => o.id === id ? { ...o, status: 'refund_requested', timeline: [...o.timeline, { status: 'refund_requested', at: Date.now() }] } : o) });
  return { replyBy: returnDeadline(Date.now()) };
}
// MOCK(backend): Hoppi POST /seller/orders/:id/refund { amountBdt, reason }. Never above the amount paid.
export function refundOrder(id: string, amountBdt: number): boolean {
  const o = getOrder(id);
  if (!o || amountBdt <= 0 || amountBdt > o.totalBdt) return false;
  set({ orders: S.orders.map(x => x.id === id ? { ...x, status: 'refunded', timeline: [...x.timeline, { status: 'refunded', at: Date.now() }] } : x) });
  return true;
}

/* Seller inbox, replies */
export function setStage(chatId: string, stage: InboxStage) { set({ inbox: S.inbox.map(c => c.chatId === chatId ? { ...c, stage } : c) }); }
// MOCK(backend): POST/PUT/DELETE /api/v2/shop/replies
export function saveReply(r: Omit<SavedReply, 'id'> & { id?: string }) {
  const cut = r.shortcut.replace(/[^a-zA-Z0-9]/g, '');
  const item: SavedReply = { id: r.id ?? `r${Date.now()}`, shortcut: `/${cut}`, text: r.text, productId: r.productId };
  set({ replies: S.replies.some(x => x.id === item.id) ? S.replies.map(x => x.id === item.id ? item : x) : [...S.replies, item] });
}
export function deleteReply(id: string): () => void { const before = S.replies; set({ replies: before.filter(r => r.id !== id) }); return () => set({ replies: before }); }

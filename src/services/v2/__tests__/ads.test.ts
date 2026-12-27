const mockReq = jest.fn();
jest.mock('../v2Http', () => ({ v2Request: (...a: unknown[]) => mockReq(...a) }));

import { __setStoreForTests, getChatListAd, mapServerAd, reportAd, trackAd, getAdPreferences, getHiddenAdvertisers, hideAdvertiser, nextAdPlace, placeSponsored, setAdPreferences, unhideAdvertiser, type Ad } from '../ads';

jest.mock('react-native-mmkv', () => ({ createMMKV: jest.fn() }));

const ad: Ad = { adId: 'a', advertiser: { id: 'x', name: 'Shop', logo: null, verified: false }, headline: 'h', body: 'b', cta: 'Message', whyToken: 't', postId: 'p1', linkUrl: null };
const chat = (id: string, o: { pinned?: boolean; unreadCount?: number } = {}) => ({ id, ...o });
const order = (items: ReturnType<typeof placeSponsored<any>>) => items.map(i => (i.kind === 'ad' ? 'AD' : i.row.id)).join(',');

const at = (n: number, id = 'a') => ({ ad: { ...ad, adId: id }, at: n });
const chats = (n: number) => Array.from({ length: n }, (_, i) => chat(String(i + 1)));

describe('placeSponsored', () => {
  it('goes where the server said, first included', () => {
    expect(order(placeSponsored(chats(5), [at(0)]))).toBe('AD,1,2,3,4,5');
    expect(order(placeSponsored(chats(5), [at(3)]))).toBe('1,2,3,AD,4,5');
  });
  it('never sits above a pinned chat, nor on top of an unread one', () => {
    expect(order(placeSponsored([chat('p', { pinned: true }), chat('q', { pinned: true }), chat('a')], [at(0)]))).toBe('p,q,AD,a');
    expect(order(placeSponsored([chat('u', { unreadCount: 1 }), chat('v', { unreadCount: 1 }), chat('a')], [at(0)]))).toBe('u,AD,v,a');
  });
  it('shows the first one at the end of a short list; later ones wait for more chats', () => {
    expect(order(placeSponsored(chats(2), [at(4), at(12, 'b')]))).toBe('1,2,AD');
    expect(order(placeSponsored(chats(5), [at(2), at(4, 'b')]))).toBe('1,2,AD,3,4,AD,5');
  });
  it('keeps every chat, and adds nothing without ads or chats', () => {
    expect(order(placeSponsored(chats(3), []))).toBe('1,2,3');
    expect(placeSponsored([], [at(0)])).toHaveLength(0);
  });
  it('puts the next ad below what is on screen', () => {
    expect(nextAdPlace(3, 9, 8)).toBe(12);
    expect(nextAdPlace(3, 9, 40)).toBe(43);
  });
});

describe('device store', () => {
  beforeEach(() => {
    const d = new Map<string, string>();
    __setStoreForTests({ getString: k => d.get(k), set: (k, v) => void d.set(k, v) });
  });
  it('hides and unhides an advertiser', () => {
    hideAdvertiser(ad, 5);
    hideAdvertiser(ad, 9);
    expect(getHiddenAdvertisers()).toEqual([{ advertiserId: 'x', name: 'Shop', hiddenAt: 9 }]);
    unhideAdvertiser('x');
    expect(getHiddenAdvertisers()).toEqual([]);
  });
  it('keeps preferences', () => {
    setAdPreferences({ limitAds: true });
    expect(getAdPreferences().limitAds).toBe(true);
  });
});

describe('ads from the server', () => {
  const server = { campaignId: 'c9', postId: 'p9', advertiser: { id: '30', name: 'Acme', logo: null }, headline: 'Big sale', body: '', ctaLabel: 'Shop now', linkUrl: 'https://acme.test', targetSummary: 'Dhaka · 18-45' };
  beforeEach(() => {
    const d = new Map<string, string>();
    __setStoreForTests({ getString: k => d.get(k), set: (k, v) => void d.set(k, v) });
    mockReq.mockReset().mockResolvedValue({ ok: true, unavailable: false, data: server });
  });
  it('keeps the advertiser link and button, or points at the post', () => {
    expect(mapServerAd(server)).toMatchObject({ linkUrl: 'https://acme.test', cta: 'Shop now', reach: ['Dhaka', '18-45'] });
    expect(mapServerAd({ ...server, linkUrl: null })).toMatchObject({ linkUrl: null, postId: 'p9', cta: 'See the post' });
    expect(mapServerAd({ ...server, linkUrl: 'javascript:alert(1)' })!.linkUrl).toBeNull();
    expect(mapServerAd({ ...server, postId: undefined })).toBeNull();
    expect(mapServerAd(null)).toBeNull();
  });
  it('asks for nothing when ads are limited, and names who is hidden', async () => {
    hideAdvertiser({ ...ad, advertiser: { ...ad.advertiser, id: '7' } });
    expect((await getChatListAd())?.ad.adId).toBe('c9');
    expect(mockReq).toHaveBeenLastCalledWith('GET', '/api/v1/ads/hopechat?hide=7');
    mockReq.mockClear();
    setAdPreferences({ limitAds: true });
    expect(await getChatListAd()).toBeNull();
    expect(mockReq).not.toHaveBeenCalled();
  });
  it('names who is already in the list, and takes the place from the server', async () => {
    mockReq.mockResolvedValue({ ok: true, unavailable: false, data: { ...server, afterChats: 9 } });
    expect((await getChatListAd(['8']))?.gap).toBe(9);
    expect(mockReq).toHaveBeenLastCalledWith('GET', '/api/v1/ads/hopechat?shown=8');
    // An older server repeats the same ad and gives no place.
    expect(await getChatListAd(['30'])).toBeNull();
    mockReq.mockResolvedValue({ ok: true, unavailable: false, data: server });
    expect((await getChatListAd())?.gap).toBeNull();
  });
  it('shows no ad when the server has none', async () => {
    mockReq.mockResolvedValue({ ok: true, unavailable: false, data: null });
    expect(await getChatListAd()).toBeNull();
  });
  it('sends the impression before the click', async () => {
    await trackAd(mapServerAd(server)!, ['impression', 'click']);
    const [, path, body] = mockReq.mock.calls[0];
    expect(path).toBe('/api/v1/ads/events');
    expect(body.events.map((e: any) => [e.type, e.surface, e.campaignId])).toEqual([['impression', 'hopechat', 'c9'], ['click', 'hopechat', 'c9']]);
  });
  it('hides a reported ad only when the report was sent', async () => {
    const a = mapServerAd(server)!;
    mockReq.mockResolvedValueOnce({ ok: false });
    expect((await reportAd(a, 'scam')).ok).toBe(false);
    expect(getHiddenAdvertisers()).toEqual([]);
    expect((await reportAd(a, 'scam')).ok).toBe(true);
    expect(getHiddenAdvertisers()[0].advertiserId).toBe('30');
  });
});

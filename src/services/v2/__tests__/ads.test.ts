const mockReq = jest.fn();
jest.mock('../v2Http', () => ({ v2Request: (...a: unknown[]) => mockReq(...a) }));

import { __setStoreForTests, getChatListAd, mapServerAd, reportAd, trackAd, getAdPreferences, getHiddenAdvertisers, hideAdvertiser, placeSponsored, setAdPreferences, unhideAdvertiser, type Ad } from '../ads';

jest.mock('react-native-mmkv', () => ({ createMMKV: jest.fn() }));

const ad: Ad = { adId: 'a', advertiser: { id: 'x', name: 'Shop', logo: null, verified: false }, headline: 'h', body: 'b', cta: 'Message', whyToken: 't', postId: 'p1', linkUrl: null };
const chat = (id: string, o: { pinned?: boolean; unreadCount?: number } = {}) => ({ id, ...o });
const order = (items: ReturnType<typeof placeSponsored<any>>) => items.map(i => (i.kind === 'ad' ? 'AD' : i.row.id)).join(',');

describe('placeSponsored', () => {
  it('goes below pinned and unread chats', () => {
    const rows = [chat('p', { pinned: true }), chat('u', { unreadCount: 2 }), chat('r1'), chat('r2')];
    expect(order(placeSponsored(rows, ad))).toBe('p,u,AD,r1,r2');
  });
  it('goes below an unread chat that is lower in the list', () => {
    const rows = [chat('p', { pinned: true }), chat('r1'), chat('u', { unreadCount: 1 }), chat('r2')];
    expect(order(placeSponsored(rows, ad))).toBe('p,r1,u,AD,r2');
  });
  it('is first only when nothing is pinned or unread', () => {
    expect(order(placeSponsored([chat('a'), chat('b')], ad))).toBe('AD,a,b');
  });
  it('is exactly one and absent when there is no ad or no chats', () => {
    const rows = [chat('a')];
    expect(placeSponsored(rows, null)).toHaveLength(1);
    expect(placeSponsored([], ad)).toHaveLength(0);
    expect(placeSponsored(rows, ad).filter(i => i.kind === 'ad')).toHaveLength(1);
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
    expect((await getChatListAd())?.adId).toBe('c9');
    expect(mockReq).toHaveBeenLastCalledWith('GET', '/api/v1/ads/hopechat?hide=7');
    mockReq.mockClear();
    setAdPreferences({ limitAds: true });
    expect(await getChatListAd()).toBeNull();
    expect(mockReq).not.toHaveBeenCalled();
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

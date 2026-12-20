import { __setStoreForTests, getAdPreferences, getHiddenAdvertisers, hideAdvertiser, placeSponsored, setAdPreferences, unhideAdvertiser, type Ad } from '../ads';

jest.mock('react-native-mmkv', () => ({ createMMKV: jest.fn() }));

const ad: Ad = { adId: 'a', advertiser: { id: 'x', name: 'Shop', logo: null, verified: false }, headline: 'h', body: 'b', cta: 'Message', whyToken: 't' };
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

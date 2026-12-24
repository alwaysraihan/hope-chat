import { Linking } from 'react-native';
import { openHopenityBestEffort, openHoppiShop } from '../src/services/hopenityLinking';

jest.mock('../src/utils/peerProfile', () => ({ hopenityProfileUrl: () => '' }));

describe('More from Hopenity links', () => {
  let open: jest.SpyInstance;
  beforeEach(() => {
    open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    open.mockClear();
    // canOpenURL lies under package visibility rules, so it must not decide anything.
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
  });
  afterEach(() => jest.restoreAllMocks());

  it('opens the app, and the shop inside it', async () => {
    await openHopenityBestEffort();
    await openHoppiShop();
    expect(open.mock.calls.map(c => c[0])).toEqual(['hopenity://hopenity.com/', 'hopenity://hoppi.live/']);
  });

  it('falls back to the store and the website without Hopenity', async () => {
    open.mockImplementation(async (url: string) => {
      if (url.startsWith('hopenity://')) throw new Error('no app');
      return undefined;
    });
    await openHopenityBestEffort();
    await openHoppiShop();
    const urls = open.mock.calls.map(c => c[0] as string);
    expect(urls[1]).toMatch(/apps\.apple\.com|^market:/);
    expect(urls[3]).toBe('https://hoppi.live/');
  });
});

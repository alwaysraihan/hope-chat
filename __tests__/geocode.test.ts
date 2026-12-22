const mockStore = new Map<string, string>();
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (k: string) => mockStore.get(k), set: (k: string, v: string) => mockStore.set(k, v), remove: (k: string) => mockStore.delete(k),
    getAllKeys: () => [...mockStore.keys()], clearAll: () => mockStore.clear(),
  }),
}));
import { NativeModules } from 'react-native';
import { GEOCODE_TIMEOUT_MS, clearGeocodeCache, formatPlace, geocodeKey, reverseGeocode } from '../src/services/geocode';
import { locationMessageText, parseLocationText } from '../src/services/v2/interactive';

const native = jest.fn();
beforeEach(() => {
  NativeModules.HopeChatGeocoder = { reverseGeocode: native };
  native.mockReset();
  clearGeocodeCache();
});

describe('geocodeKey', () => {
  it('rounds to 4 decimals', () => {
    expect(geocodeKey(23.746612, 90.374188)).toBe('23.7466,90.3742');
    expect(geocodeKey(23.74662, 90.37421)).toBe(geocodeKey(23.746612, 90.374188));
  });
});

describe('formatPlace', () => {
  it('joins the nearest part and the town', () => {
    expect(formatPlace({ name: '12 Road 27', thoroughfare: 'Dhanmondi 27', locality: 'Dhaka', country: 'Bangladesh' })).toBe('Dhanmondi 27, Dhaka');
    expect(formatPlace({ subLocality: 'Gulshan', locality: 'Dhaka' })).toBe('Gulshan, Dhaka');
  });
  it('skips unnamed roads, numbers and plus codes', () => {
    expect(formatPlace({ thoroughfare: 'Unnamed Road', name: 'QC8M+2X', administrativeArea: 'Sylhet Division' })).toBe('Sylhet Division');
    expect(formatPlace({ name: '42', locality: 'Riyadh' })).toBe('Riyadh');
  });
  it('does not repeat itself and gives null for nothing', () => {
    expect(formatPlace({ name: 'Dhaka', locality: 'Dhaka' })).toBe('Dhaka');
    expect(formatPlace({})).toBeNull();
    expect(formatPlace(null)).toBeNull();
  });
});

describe('reverseGeocode', () => {
  it('asks once per rounded position, then uses the cache', async () => {
    native.mockResolvedValue({ thoroughfare: 'Dhanmondi 27', locality: 'Dhaka' });
    const both = await Promise.all([reverseGeocode(23.74661, 90.37419), reverseGeocode(23.746612, 90.374188)]);
    expect(both).toEqual(['Dhanmondi 27, Dhaka', 'Dhanmondi 27, Dhaka']);
    expect(await reverseGeocode(23.74661, 90.37419)).toBe('Dhanmondi 27, Dhaka');
    expect(native).toHaveBeenCalledTimes(1);
    expect(mockStore.get('23.7466,90.3742')).toBe('Dhanmondi 27, Dhaka');
  });
  it('returns null instead of throwing', async () => {
    native.mockRejectedValue(new Error('offline'));
    expect(await reverseGeocode(1, 2)).toBeNull();
    delete NativeModules.HopeChatGeocoder;
    expect(await reverseGeocode(3, 4)).toBeNull();
    expect(await reverseGeocode(NaN, 4)).toBeNull();
  });
  it('gives up after the timeout', async () => {
    jest.useFakeTimers();
    native.mockReturnValue(new Promise(() => {}));
    const p = reverseGeocode(5, 6);
    jest.advanceTimersByTime(GEOCODE_TIMEOUT_MS);
    expect(await p).toBeNull();
    jest.useRealTimers();
  });
});

describe('location message text', () => {
  const c = { lat: 23.8103, lng: 90.4125 };
  it('reads both the plain and the named form', () => {
    expect(parseLocationText(locationMessageText(c))).toEqual({ coords: c, label: undefined });
    expect(locationMessageText(c, 'Dhanmondi 27,\nDhaka')).toBe('\u{1F4CD} Location: Dhanmondi 27, Dhaka\nhttps://maps.apple.com/?ll=23.81030,90.41250');
    expect(parseLocationText(locationMessageText(c, 'Dhanmondi 27, Dhaka'))).toEqual({ coords: c, label: 'Dhanmondi 27, Dhaka' });
  });
  it('leaves other text alone', () => {
    expect(parseLocationText('see https://maps.apple.com/?ll=1,2')).toBeNull();
    expect(parseLocationText(`${locationMessageText(c)} come here`)).toBeNull();
    expect(parseLocationText('\u{1F4CD} Location: https://maps.apple.com/?ll=99,2')).toBeNull();
  });
});

import { createDownloadGate, DEFAULT_DATA_SAVER } from '../interactiveCore';

const on = { ...DEFAULT_DATA_SAVER, enabled: true };

describe('createDownloadGate', () => {
  it('always downloads when data saver is off', () => {
    const g = createDownloadGate(() => DEFAULT_DATA_SAVER);
    expect(g.get('videos')).toBe(true);
  });
  it('wifi mode follows connection, ask never downloads', () => {
    const g = createDownloadGate(() => on);
    expect(g.get('photos')).toBe(false);
    g.setWifi(true);
    expect(g.get('photos')).toBe(true);
    expect(g.get('videos')).toBe(false);
  });
  it('notifies only on real change and applies new settings live', () => {
    const g = createDownloadGate(() => on);
    const f = jest.fn();
    const off = g.subscribe(f);
    g.setWifi(false);
    expect(f).not.toHaveBeenCalled();
    g.set({ ...on, videos: 'always' });
    expect(f).toHaveBeenCalledTimes(1);
    expect(g.get('videos')).toBe(true);
    off();
    expect(g.size()).toBe(0);
  });
});

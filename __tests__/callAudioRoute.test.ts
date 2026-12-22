import {
  INITIAL_ROUTE_STATE,
  defaultCallRoute,
  parseAndroidRoutes,
  parseIOSRoutes,
  planCallRoute,
} from '../src/components/call/callAudioRoute';

const builtIn = ['earpiece', 'speaker'] as const;
const withBt = ['earpiece', 'speaker', 'bluetooth'] as const;

describe('call audio routing', () => {
  it('defaults to earpiece for voice and speaker for video, headset first', () => {
    expect(defaultCallRoute('audio', [...builtIn])).toBe('earpiece');
    expect(defaultCallRoute('video', [...builtIn])).toBe('speaker');
    expect(defaultCallRoute('audio', [...withBt])).toBe('bluetooth');
    expect(defaultCallRoute('video', ['speaker', 'wired'])).toBe('wired');
  });

  it('reports the route iOS is really using, with the headset name', () => {
    const { devices, active } = parseIOSRoutes([
      { name: 'Speaker', type: 'Speaker' },
      { name: 'iPhone Microphone', type: 'Phone' },
      { name: 'AirPods Pro', type: 'Bluetooth', selected: true },
    ]);
    expect(active).toBe('bluetooth');
    expect(devices.find(d => d.id === 'bluetooth')?.name).toBe('AirPods Pro');
  });

  it('keeps Android Bluetooth listed and drops the earpiece for a wired headset', () => {
    expect(parseAndroidRoutes(['bluetooth', 'earpiece']).map(d => d.id)).toContain('bluetooth');
    expect(parseAndroidRoutes(['headset']).map(d => d.id)).not.toContain('earpiece');
  });

  it('switches to a headset that connects mid-call', () => {
    const plan = planCallRoute({
      state: { userChoice: 'speaker', previous: [...builtIn] },
      kind: 'audio',
      available: [...withBt],
      actual: 'speaker',
      settling: false,
    });
    expect(plan.apply).toBe('bluetooth');
    expect(plan.connected).toBe('bluetooth');
  });

  it('applies the default on joining', () => {
    const plan = planCallRoute({
      state: INITIAL_ROUTE_STATE,
      kind: 'video',
      available: [...builtIn],
      actual: 'earpiece',
      settling: true,
    });
    expect(plan.apply).toBe('speaker');
  });

  it('keeps a route picked outside the app, but restores a dropped speaker override', () => {
    const picked = planCallRoute({
      state: { userChoice: null, previous: [...withBt] },
      kind: 'audio',
      available: [...withBt],
      actual: 'speaker',
      settling: false,
    });
    expect(picked.apply).toBeNull();
    expect(picked.state.userChoice).toBe('speaker');

    const reset = planCallRoute({
      state: { userChoice: null, previous: [...builtIn] },
      kind: 'video',
      available: [...builtIn],
      actual: 'earpiece',
      settling: false,
    });
    expect(reset.apply).toBe('speaker');
  });
});

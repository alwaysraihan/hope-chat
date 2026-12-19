/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, any>>();
  return {
    createMMKV: ({ id }: { id: string }) => {
      if (!stores.has(id)) stores.set(id, new Map());
      const m = stores.get(id)!;
      return {
        set: (k: string, v: any) => void m.set(k, v),
        getString: (k: string) => (typeof m.get(k) === 'string' ? m.get(k) : undefined),
        getNumber: (k: string) => (typeof m.get(k) === 'number' ? m.get(k) : undefined),
        remove: (k: string) => void m.delete(k),
        contains: (k: string) => m.has(k),
        getAllKeys: () => [...m.keys()],
        clearAll: () => m.clear(),
      };
    },
  };
});

const fetchMock = jest.fn();
(globalThis as any).fetch = fetchMock;

type Mods = {
  peer: typeof import('../peerSession');
  sm: typeof import('../secureMessaging');
  id: typeof import('../identity');
  gk: typeof import('../senderKey');
  rk: typeof import('../groupRekey');
};
/** A fully separate "device": its own module registry and so its own MMKV. */
function device(): Mods {
  let m!: Mods;
  jest.isolateModules(() => {
    m = {
      peer: require('../peerSession'),
      sm: require('../secureMessaging'),
      id: require('../identity'),
      gk: require('../senderKey'),
      rk: require('../groupRekey'),
    };
  });
  return m;
}

function bundleOf(d: Mods, protocol?: number): any {
  const b: any = { ...d.id.publicBundle() };
  if (protocol != null) b.protocol = protocol;
  return b;
}

function serve(bundles: any[]) {
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ responseObject: { bundles } }),
  });
}

describe('send mode per recipient set', () => {
  it('all devices v2 -> e2ee', async () => {
    const bob = device();
    const a = device();
    serve([bundleOf(bob, 2)]);
    const r = await a.peer.resolvePeerKeys('t', 'c-all', 'bob');
    expect(r.mode).toBe('e2ee');
  });

  it('mixed (one old device) -> legacy', async () => {
    const a = device();
    serve([bundleOf(device(), 2), bundleOf(device() /* no protocol */)]);
    const r = await a.peer.resolvePeerKeys('t', 'c-mixed', 'bob');
    expect(r).toEqual({ mode: 'legacy', reason: 'peer-not-v2' });
  });

  it('keys published without capability (old app) -> legacy', async () => {
    const a = device();
    serve([bundleOf(device())]);
    const r = await a.peer.resolvePeerKeys('t', 'c-old', 'bob');
    expect(r.mode).toBe('legacy');
    const s = await a.peer.sealDirectMessage('t', 'c-old', 'bob', 'hi');
    expect(s.kind).toBe('legacy'); // caller then writes HC1, never HC2
  });

  it('no bundles at all -> legacy', async () => {
    const a = device();
    serve([]);
    expect((await a.peer.resolvePeerKeys('t', 'c-none', 'bob')).mode).toBe('legacy');
  });
});

describe('no downgrade', () => {
  it('a conversation that used v2 refuses when the peer drops to no/old keys', async () => {
    const bob = device();
    const a = device();
    serve([bundleOf(bob, 2)]);
    expect((await a.peer.sealDirectMessage('t', 'c-nd', 'bob', 'x')).kind).toBe('sealed');
    serve([]);
    // fresh bundle fetch needed: drop the cached session shortcut
    const a2 = a; // same registry keeps stores
    a2.peer.clearPeerBundles();
    a2.peer.markConversationEncrypted('c-nd');
    expect((await a2.peer.resolvePeerKeys('t', 'c-nd', 'bob')).mode).toBe('blocked');
    serve([bundleOf(bob)]); // keys but old protocol
    expect((await a2.peer.sealDirectMessage('t', 'c-nd', 'bob', 'x')).kind).toBe('refuse');
  });
});

describe('round trip', () => {
  it('HC2 text, multi-device, and replies both ways', async () => {
    const alice = device();
    const bob = device();
    const bobPhone = bundleOf(bob, 2);
    serve([bobPhone]);
    const s = await alice.peer.sealDirectMessage('t', 'c-rt', 'bob', 'hello bob');
    expect(s.kind).toBe('sealed');
    const wire = (s as any).wire as string;
    expect(wire.startsWith('HC2:')).toBe(true);
    expect(wire).not.toContain('hello bob');
    const aliceId = alice.id.deviceId();
    const got = bob.sm.decryptIncoming('m1', 'c-rt', aliceId, wire);
    expect(got).toBe('hello bob');

    const back = bob.sm.encryptOutgoing('c-rt', bundleOf(alice, 2), 'hi alice');
    expect(back).toBeTruthy();
    expect(alice.sm.decryptIncoming('m2', 'c-rt', bob.id.deviceId(), back!)).toBe('hi alice');
  });

  it('old clients keep getting the old format when the peer is not v2', async () => {
    const alice = device();
    serve([bundleOf(device())]);
    const s = await alice.peer.sealDirectMessage('t', 'c-fmt', 'bob', 'hi');
    expect(s).toEqual({ kind: 'legacy' });
  });
});

describe('group rekey on removal', () => {
  it('rotates on local roster loss, not on join; and on server event once per epoch', () => {
    const d = device();
    const g = 'grp1';
    const k0 = d.gk.getOrCreateOwnSenderKey(g).keyId;
    expect(d.rk.handleGroupMembersObserved(g, ['a', 'b', 'c'])).toBe(false); // baseline
    expect(d.rk.handleGroupMembersObserved(g, ['a', 'b', 'c', 'd'])).toBe(false); // join
    expect(d.gk.getOrCreateOwnSenderKey(g).keyId).toBe(k0);
    expect(d.rk.handleGroupMembersObserved(g, ['a', 'b', 'd'])).toBe(true); // c removed
    const k1 = d.gk.getOrCreateOwnSenderKey(g).keyId;
    expect(k1).not.toBe(k0);
    expect(d.rk.handleGroupRekeyEvent(g, 5)).toBe(true);
    const k2 = d.gk.getOrCreateOwnSenderKey(g).keyId;
    expect(k2).not.toBe(k1);
    expect(d.rk.handleGroupRekeyEvent(g, 5)).toBe(false); // duplicate epoch
    expect(d.gk.getOrCreateOwnSenderKey(g).keyId).toBe(k2);
  });

  it('a removed member holding the old key cannot read post-rekey messages', () => {
    const sender = device();
    const removed = device();
    const g = 'grp2';
    removed.gk.acceptDistribution(sender.gk.buildDistribution(g, 'u1'));
    const before = sender.gk.encryptGroupWithSenderKey(g, 'u1', 'before')!;
    expect(removed.gk.decryptGroupMessage(g, before)).toBe('before');
    sender.rk.handleGroupRekeyEvent(g, 1);
    const after = sender.gk.encryptGroupWithSenderKey(g, 'u1', 'secret after')!;
    expect(removed.gk.decryptGroupMessage(g, after)).toBeNull();
  });
});

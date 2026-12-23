/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Group sender keys (HCG2) end to end, against an in-memory stand-in for the
 * server's key directory and sender-key mailbox. Each "device" is a separate
 * module registry, so it has its own identity, sessions and key stores.
 */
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

export {};

type Mods = {
  gsk: typeof import('../groupSenderKeys');
  sk: typeof import('../senderKey');
  sm: typeof import('../secureMessaging');
  id: typeof import('../identity');
  rk: typeof import('../groupRekey');
  store: typeof import('../sessionStore');
};
type Device = Mods & { userId: string; protocol: number | null; signOut: () => void };

function device(userId: string, protocol: number | null = 3): Device {
  let m!: Mods;
  jest.isolateModules(() => {
    m = {
      gsk: require('../groupSenderKeys'),
      sk: require('../senderKey'),
      sm: require('../secureMessaging'),
      id: require('../identity'),
      rk: require('../groupRekey'),
      store: require('../sessionStore'),
    };
  });
  const signOut = () => {
    m.store.clearAllE2eeData();
    m.sk.clearSenderKeys();
    m.gsk.clearGroupSenderKeyState();
    m.id.renewSignedPreKey();
  };
  return { ...m, userId, protocol, signOut };
}

// ── Fake server ─────────────────────────────────────────────────────────────

type Row = {
  id: number;
  groupId: string;
  senderUserId: string;
  senderDeviceId: string;
  recipientUserId: string;
  recipientDeviceId: string;
  ciphertext: string;
};
const server = {
  devices: [] as Device[],
  members: new Map<string, Set<string>>(),
  rows: [] as Row[],
  nextId: 1,
  batchDown: false,
  postDown: false,
  reset() {
    this.devices = [];
    this.members = new Map();
    this.rows = [];
    this.nextId = 1;
    this.batchDown = false;
    this.postDown = false;
  },
};

function bundleOf(d: Device): any {
  const b: any = { ...d.id.publicBundle(), oneTimePreKey: null, oneTimePreKeyId: null };
  b.protocol = d.protocol;
  return b;
}

const ok = (responseObject: any) => ({ ok: true, json: async () => ({ responseObject }) });

(globalThis as any).fetch = jest.fn(async (url: string, init?: any) => {
  const me = String(init?.headers?.Authorization ?? '').replace('Bearer ', '');
  const body = init?.body ? JSON.parse(init.body) : {};
  if (url.endsWith('/e2ee/keys/batch')) {
    if (server.batchDown) return { ok: false, json: async () => ({}) };
    const users: Record<string, any[]> = {};
    for (const uid of body.userIds) {
      users[uid] = server.devices.filter(d => d.userId === uid).map(bundleOf);
    }
    return ok({ users });
  }
  if (url.endsWith('/e2ee/sender-keys') && init?.method === 'POST') {
    if (server.postDown) return { ok: false, json: async () => ({}) };
    const members = server.members.get(String(body.groupId)) ?? new Set();
    if (!members.has(me)) return { ok: false, json: async () => ({}) };
    for (const it of body.items) {
      if (!members.has(it.userId)) continue; // the server drops non-members
      server.rows.push({
        id: server.nextId++,
        groupId: String(body.groupId),
        senderUserId: me,
        senderDeviceId: body.senderDeviceId,
        recipientUserId: it.userId,
        recipientDeviceId: it.deviceId,
        ciphertext: it.ciphertext,
      });
    }
    return ok({ stored: body.items.length });
  }
  if (url.includes('/e2ee/sender-keys?deviceId=')) {
    const dev = decodeURIComponent(url.split('deviceId=')[1]!);
    const items = server.rows.filter(r => r.recipientUserId === me && r.recipientDeviceId === dev);
    return ok({ items, more: false });
  }
  if (url.endsWith('/e2ee/sender-keys/ack')) {
    server.rows = server.rows.filter(r => !(r.recipientUserId === me && body.ids.includes(r.id)));
    return ok({});
  }
  return { ok: false, json: async () => ({}) };
});

function join(groupId: string, ...devs: Device[]) {
  for (const d of devs) if (!server.devices.includes(d)) server.devices.push(d);
  const set = server.members.get(groupId) ?? new Set<string>();
  devs.forEach(d => set.add(d.userId));
  server.members.set(groupId, set);
}
function leave(groupId: string, userId: string) {
  server.members.get(groupId)?.delete(userId);
}
const membersOf = (g: string) => [...(server.members.get(g) ?? [])];

async function send(d: Device, g: string, text: string) {
  d.gsk.invalidateGroupDevices(g);
  return d.gsk.sealGroupMessage(d.userId, g, d.userId, membersOf(g), text);
}
async function read(d: Device, g: string, wire: string, sender: string): Promise<string | null> {
  await d.gsk.syncSenderKeys(d.userId);
  return d.sk.decryptGroupMessage(g, wire, sender);
}

beforeEach(() => server.reset());

describe('distribution', () => {
  it('seals once for the group and every member device can read it (multi-device)', async () => {
    const alice = device('alice');
    const bobPhone = device('bob');
    const bobTablet = device('bob');
    join('g1', alice, bobPhone, bobTablet);

    const r = await send(alice, 'g1', 'hello group');
    expect(r.kind).toBe('sealed');
    const wire = (r as any).wire as string;
    expect(wire.startsWith('HCG2:')).toBe(true);
    expect(wire).not.toContain('hello group');
    // One mailbox row per bob device, none for alice's own sending device.
    expect(server.rows.map(x => x.recipientDeviceId).sort()).toEqual(
      [bobPhone.id.deviceId(), bobTablet.id.deviceId()].sort(),
    );
    expect(server.rows.every(x => x.ciphertext.startsWith('HC2:'))).toBe(true);
    expect(server.rows.every(x => !x.ciphertext.includes('chainKey'))).toBe(true);

    expect(await read(bobPhone, 'g1', wire, 'alice')).toBe('hello group');
    expect(await read(bobTablet, 'g1', wire, 'alice')).toBe('hello group');
    expect(server.rows).toHaveLength(0); // acknowledged

    // The key is handed out once, not per message.
    const r2 = await send(alice, 'g1', 'second');
    expect(server.rows).toHaveLength(0);
    expect(bobPhone.sk.decryptGroupMessage('g1', (r2 as any).wire, 'alice')).toBe('second');
  });

  it('two members handing keys to each other at the same time both read', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('g2', alice, bob);
    const a = (await send(alice, 'g2', 'from alice')) as any;
    const b = (await send(bob, 'g2', 'from bob')) as any;
    expect(await read(bob, 'g2', a.wire, 'alice')).toBe('from alice');
    expect(await read(alice, 'g2', b.wire, 'bob')).toBe('from bob');
  });

  it('a member who signs out and in again on the same phone gets the key again', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('g9', alice, bob);
    expect(await read(bob, 'g9', ((await send(alice, 'g9', 'before')) as any).wire, 'alice')).toBe('before');
    const name = bob.id.deviceId();
    bob.signOut();
    expect(bob.id.deviceId()).toBe(name);
    const r = (await send(alice, 'g9', 'after')) as any;
    expect(server.rows).toHaveLength(1);
    expect(await read(bob, 'g9', r.wire, 'alice')).toBe('after');
    expect(await read(alice, 'g9', ((await send(bob, 'g9', 'hi')) as any).wire, 'bob')).toBe('hi');
  });

  it('a later key envelope still opens when the first one was lost', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('g3', alice, bob);
    await send(alice, 'g3', 'one');
    server.rows = []; // first envelope never delivered
    alice.rk.handleGroupRekeyEvent('g3', 1); // new key -> second envelope on the same session
    const r = (await send(alice, 'g3', 'two')) as any;
    expect(server.rows).toHaveLength(1);
    expect(await read(bob, 'g3', r.wire, 'alice')).toBe('two');
  });

  it('messages read out of order (newest page first) and a replay is refused', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('g4', alice, bob);
    const w: string[] = [];
    for (const t of ['m0', 'm1', 'm2', 'm3']) w.push(((await send(alice, 'g4', t)) as any).wire);
    await bob.gsk.syncSenderKeys('bob');
    expect(bob.sk.decryptGroupMessage('g4', w[3]!, 'alice')).toBe('m3');
    expect(bob.sk.decryptGroupMessage('g4', w[1]!, 'alice')).toBe('m1');
    expect(bob.sk.decryptGroupMessage('g4', w[0]!, 'alice')).toBe('m0');
    expect(bob.sk.decryptGroupMessage('g4', w[2]!, 'alice')).toBe('m2');
    expect(bob.sk.decryptGroupMessage('g4', w[2]!, 'alice')).toBeNull(); // key used once
  });

  it('a member cannot pass off another member\'s ciphertext as their own', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('g5', alice, bob);
    const r = (await send(alice, 'g5', 'said by alice')) as any;
    await bob.gsk.syncSenderKeys('bob');
    expect(bob.sk.decryptGroupMessage('g5', r.wire, 'mallory')).toBeNull();
    expect(bob.sk.decryptGroupMessage('g5', r.wire, 'alice')).toBe('said by alice');
  });

  it('a key envelope relabelled with another sender is dropped', async () => {
    const alice = device('alice');
    const bob = device('bob');
    const carol = device('carol');
    join('g6', alice, bob, carol);
    await send(alice, 'g6', 'x');
    for (const row of server.rows) row.senderUserId = 'carol'; // server lies about the sender
    const installed = await bob.gsk.syncSenderKeys('bob');
    expect(installed).toEqual([]);
    expect(server.rows.filter(r => r.recipientUserId === 'bob')).toHaveLength(0); // dropped, not retried forever
  });
});

describe('fallback to HCG1', () => {
  it('any member device below protocol 3 keeps the group on HCG1', async () => {
    const alice = device('alice');
    const bob = device('bob');
    const bobOld = device('bob', 2);
    join('f1', alice, bob, bobOld);
    expect((await send(alice, 'f1', 'x')).kind).toBe('legacy');
    expect(server.rows).toHaveLength(0);
    expect(alice.gsk.groupUsesSenderKeys('f1')).toBe(false);
  });

  it('a device with no protocol (old store app) or a member with no keys keeps HCG1', async () => {
    const alice = device('alice');
    join('f2', alice, device('bob', null));
    expect((await send(alice, 'f2', 'x')).kind).toBe('legacy');

    const alice2 = device('alice');
    join('f3', alice2);
    server.members.get('f3')!.add('dave'); // dave never published keys
    expect((await send(alice2, 'f3', 'x')).kind).toBe('legacy');
  });

  it('directory unreachable on a fresh group -> HCG1, not a failed send', async () => {
    const alice = device('alice');
    join('f4', alice, device('bob'));
    server.batchDown = true;
    expect((await send(alice, 'f4', 'x')).kind).toBe('legacy');
  });
});

describe('never downgrade', () => {
  it('a group that used HCG2 stays on it when an old device appears; that device is skipped', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('d1', alice, bob);
    expect((await send(alice, 'd1', 'first')).kind).toBe('sealed');

    const carolOld = device('carol', null);
    const carolNew = device('carol', 2); // HC2 but not HCG2: can still be handed the key
    join('d1', carolOld, carolNew);
    const r = await send(alice, 'd1', 'second');
    expect(r.kind).toBe('sealed');
    const recipients = server.rows.map(x => x.recipientDeviceId);
    expect(recipients).toContain(carolNew.id.deviceId());
    expect(recipients).not.toContain(carolOld.id.deviceId());
  });

  it('a receiver that got a key marks the group too', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('d2', alice, bob);
    await send(alice, 'd2', 'x');
    await bob.gsk.syncSenderKeys('bob');
    expect(bob.gsk.groupUsesSenderKeys('d2')).toBe(true);
    join('d2', device('old', null));
    expect((await send(bob, 'd2', 'y')).kind).toBe('sealed');
  });

  it('keys that cannot be delivered refuse the send instead of falling back', async () => {
    const alice = device('alice');
    join('d3', alice, device('bob'));
    await send(alice, 'd3', 'x');
    server.batchDown = true;
    expect((await send(alice, 'd3', 'y')).kind).toBe('refuse');
    server.batchDown = false;
    join('d3', device('carol'));
    server.postDown = true;
    expect((await send(alice, 'd3', 'z')).kind).toBe('refuse');
  });
});

describe('membership changes', () => {
  it('rotates when a member leaves: they cannot read on, the rest can', async () => {
    const alice = device('alice');
    const bob = device('bob');
    const carol = device('carol');
    join('r1', alice, bob, carol);
    const before = (await send(alice, 'r1', 'before')) as any;
    expect(await read(carol, 'r1', before.wire, 'alice')).toBe('before');
    const k0 = alice.sk.getOrCreateOwnSenderKey('r1').keyId;

    leave('r1', 'carol');
    const after = (await send(alice, 'r1', 'after carol left')) as any;
    expect(alice.sk.getOrCreateOwnSenderKey('r1').keyId).not.toBe(k0);
    expect(server.rows.some(x => x.recipientUserId === 'carol')).toBe(false);
    expect(await read(carol, 'r1', after.wire, 'alice')).toBeNull();
    expect(await read(bob, 'r1', after.wire, 'alice')).toBe('after carol left');
  });

  it('a server rekey event rotates and the new key reaches the remaining members', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('r2', alice, bob);
    await send(alice, 'r2', 'x');
    await bob.gsk.syncSenderKeys('bob');
    alice.rk.handleGroupRekeyEvent('r2', 7);
    const r = (await send(alice, 'r2', 'after rekey')) as any;
    expect(await read(bob, 'r2', r.wire, 'alice')).toBe('after rekey');
  });

  it('a new member gets the key before the next message but cannot read earlier ones', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('j1', alice, bob);
    const early = (await send(alice, 'j1', 'before dave')) as any;
    const dave = device('dave');
    join('j1', dave);
    const firstRow = server.nextId;
    const late = (await send(alice, 'j1', 'welcome dave')) as any;
    // Only the newcomer is handed a key; bob already holds the current one.
    expect(server.rows.filter(x => x.id >= firstRow).map(x => x.recipientUserId)).toEqual(['dave']);
    expect(await read(dave, 'j1', late.wire, 'alice')).toBe('welcome dave');
    expect(dave.sk.decryptGroupMessage('j1', early.wire, 'alice')).toBeNull();
  });
});

describe('decryptIncoming', () => {
  it('reads HCG2 with the sender check and caches the result', async () => {
    const alice = device('alice');
    const bob = device('bob');
    join('i1', alice, bob);
    const r = (await send(alice, 'i1', 'cached')) as any;
    expect(bob.sm.decryptIncoming('m1', 'i1', '', r.wire, undefined, { senderUserId: 'alice' })).toBe('🔒 Decrypting…');
    await bob.gsk.syncSenderKeys('bob');
    expect(bob.sm.decryptIncoming('m1', 'i1', '', r.wire, undefined, { senderUserId: 'alice' })).toBe('cached');
    // A second render is a cache hit, even though the chain key was used.
    expect(bob.sm.decryptIncoming('m1', 'i1', '', r.wire, undefined, { senderUserId: 'alice' })).toBe('cached');
  });

  it('the sender can open its own message from history', async () => {
    const alice = device('alice');
    join('i2', alice, device('bob'));
    const r = (await send(alice, 'i2', 'mine')) as any;
    expect(alice.sk.decryptGroupMessage('i2', r.wire, 'alice')).toBe('mine');
  });
});

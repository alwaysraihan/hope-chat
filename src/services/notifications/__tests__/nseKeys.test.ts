/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Reading HC2 / HCG2 messages for a banner without costing the chat its place.
 * Set NSE_VECTORS=<file> to also write the messages and key copies out, for
 * checking HopeChatRatchet.swift against this code (scripts/check-nse-ratchet.sh).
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
        addOnValueChangedListener: () => ({ remove: () => undefined }),
      };
    },
  };
});
jest.mock('../../../redux/store', () => ({ store: { getState: () => ({ auth: { profile: { userId: 'bob' } } }) } }));
jest.mock('../../hopenitySharedAuth', () => ({ readPersistedHopenityUser: () => null }));

export {};
declare const process: any;

type Mods = {
  sm: typeof import('../../e2ee/secureMessaging');
  id: typeof import('../../e2ee/identity');
  sk: typeof import('../../e2ee/senderKey');
  nse: typeof import('../nseKeys');
  push: typeof import('../decryptNotificationBody');
};
/** One phone: its own modules, so its own keys and sessions. */
function phone(): Mods {
  let m!: Mods;
  jest.isolateModules(() => {
    m = {
      sm: require('../../e2ee/secureMessaging'),
      id: require('../../e2ee/identity'),
      sk: require('../../e2ee/senderKey'),
      nse: require('../nseKeys'),
      push: require('../decryptNotificationBody'),
    };
  });
  return m;
}
function bundle(p: Mods, oneTime = false): any {
  const b: any = { ...p.id.publicBundle(), protocol: 3 };
  if (oneTime) {
    const [k] = p.id.generateOneTimePreKeys(1);
    b.oneTimePreKeyId = k!.id;
    b.oneTimePreKey = k!.pub;
  }
  return b;
}

type Vector = { name: string; keys: unknown; chatId: string; sender: string; wire: string; expect: string | null };
const vectors: Vector[] = [];
const copy = (p: Mods) => JSON.parse(JSON.stringify(p.nse.buildNseKeySnapshot()));

afterAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  if (process.env.NSE_VECTORS) require('fs').writeFileSync(process.env.NSE_VECTORS, JSON.stringify(vectors));
});

it('the key copy never changes a session, and holds nothing that can send', () => {
  const alice = phone();
  const bob = phone();
  const toBob = bundle(bob, true);
  const send = (t: string) => alice.sm.encryptOutgoing('7', toBob, t)!;

  // First contact, app closed for all of it: every message comes from the same copy.
  const before = copy(bob);
  const first = ['Hi 👋', 'কেমন আছো?', 'third'].map(send);
  first.forEach((wire, i) =>
    vectors.push({ name: `first contact ${i}`, keys: before, chatId: '7', sender: 'alice', wire, expect: ['Hi 👋', 'কেমন আছো?', 'third'][i]! }));
  expect(copy(bob)).toEqual(before);
  first.forEach((wire, i) => expect(bob.sm.decryptIncoming(`a${i}`, '7', '', wire)).toBe(['Hi 👋', 'কেমন আছো?', 'third'][i]));

  // A replay of the first message must not open a second time.
  vectors.push({ name: 'replay', keys: copy(bob), chatId: '7', sender: 'alice', wire: first[0]!, expect: null });

  // Same chain, with a gap, then a new chain after Bob answered.
  const known = copy(bob);
  const more = ['four', 'five', 'six'].map(send);
  vectors.push({ name: 'gap in a chain', keys: known, chatId: '7', sender: 'alice', wire: more[2]!, expect: 'six' });
  more.forEach((w, i) => bob.sm.decryptIncoming(`m${i}`, '7', '', w));
  const reply = bob.sm.encryptOutgoing('7', bundle(alice), 'reply')!;
  expect(alice.sm.decryptIncoming('r', '7', '', reply)).toBe('reply');
  const answered = copy(bob);
  const next = ['after your reply', 'and one more'].map(send);
  next.forEach((wire, i) =>
    vectors.push({ name: `new chain ${i}`, keys: answered, chatId: '7', sender: 'alice', wire, expect: ['after your reply', 'and one more'][i]! }));
  expect(bob.sm.decryptIncoming('n0', '7', '', next[0]!)).toBe('after your reply');

  vectors.push({ name: 'another chat', keys: answered, chatId: '8', sender: 'alice', wire: next[1]!, expect: null });
  const text = JSON.stringify(answered);
  for (const secret of ['sendChain', 'signing', 'own:', 'skd-']) expect(text).not.toContain(secret);
});

it('two phones on one account each read their own copy', () => {
  const alice = phone();
  const [one, two] = [phone(), phone()];
  const keys = copy(two);
  const wire = alice.sm.encryptOutgoingMultiDevice('9', [bundle(one), bundle(two)], 'to both')!;
  vectors.push({ name: 'second phone', keys, chatId: '9', sender: 'alice', wire, expect: 'to both' });
  vectors.push({ name: 'not for this phone', keys: copy(phone()), chatId: '9', sender: 'alice', wire, expect: null });
  expect(two.sm.decryptIncoming('x', '9', '', wire)).toBe('to both');
});

it('group messages, with the sender checked', () => {
  const alice = phone();
  const bob = phone();
  bob.sk.acceptDistribution(alice.sk.buildDistribution('g1', 'alice'));
  const keys = copy(bob);
  const wires = ['one', 'two 🎉', 'তিন'].map(t => alice.sm.encryptGroupOutgoing('g1', 'alice', t)!);
  vectors.push({ name: 'group', keys, chatId: 'g1', sender: 'alice', wire: wires[0]!, expect: 'one' });
  vectors.push({ name: 'group ahead', keys, chatId: 'g1', sender: 'alice', wire: wires[2]!, expect: 'তিন' });
  vectors.push({ name: 'group wrong sender', keys, chatId: 'g1', sender: 'mallory', wire: wires[0]!, expect: null });
  vectors.push({ name: 'group without its key', keys: copy(phone()), chatId: 'g1', sender: 'alice', wire: wires[0]!, expect: null });
  expect(copy(bob)).toEqual(keys);
});

it('Android: the banner shows the text and the chat still opens every message', () => {
  const alice = phone();
  const bob = phone();
  const toBob = bundle(bob);
  const wires = ['one', 'two', 'three'].map(t => alice.sm.encryptOutgoing('7', toBob, t)!);
  const push = (i: number) => ({ type: 'MESSAGE', chatId: '7', messageId: `m${i}`, sender_user_id: 'alice', cipher: wires[i]! });
  // The second push arrives first.
  expect(bob.push.decryptNotificationBody(push(1))).toBe('two');
  expect(bob.push.decryptNotificationBody(push(0))).toBe('one');
  expect(bob.push.decryptNotificationBody(push(0))).toBe('one'); // delivered twice
  ['one', 'two', 'three'].forEach((t, i) => expect(bob.sm.decryptIncoming(`m${i}`, '7', '', wires[i]!)).toBe(t));
  // Without a message id the text could not be kept for the chat: leave the key alone.
  const later = alice.sm.encryptOutgoing('7', toBob, 'four')!;
  expect(bob.push.decryptNotificationBody({ chatId: '7', sender_user_id: 'alice', cipher: later })).toBeNull();
  expect(bob.sm.decryptIncoming('m4', '7', '', later)).toBe('four');
  // A message for somebody else is a placeholder, never an error text.
  expect(phone().push.decryptNotificationBody(push(2))).toBeNull();
});

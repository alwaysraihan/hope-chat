/* eslint-disable @typescript-eslint/no-explicit-any */
/** Texts saved before the app noted their chat, and long unread chats. */
jest.mock('react-native', () => ({ NativeModules: {}, Platform: { OS: 'ios' }, DeviceEventEmitter: { emit: () => undefined }, AppState: { addEventListener: () => undefined } }));
jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, any>>();
  return {
    createMMKV: ({ id }: { id: string }) => {
      if (!stores.has(id)) stores.set(id, new Map());
      const m = stores.get(id)!;
      return { getString: (k: string) => m.get(k), getBoolean: () => undefined, set: (k: string, v: any) => void m.set(k, String(v)), remove: (k: string) => m.delete(k), clearAll: () => m.clear(), getAllKeys: () => [...m.keys()], trim: () => undefined };
    },
  };
});
export {};

function phone() {
  let m!: { sm: typeof import('../secureMessaging'); id: typeof import('../identity'); st: typeof import('../sessionStore') };
  jest.isolateModules(() => {
    m = { sm: require('../secureMessaging'), id: require('../identity'), st: require('../sessionStore') };
  });
  const bundle = () => ({ ...m.id.publicBundle(), protocol: 4, oneTimePreKey: null, oneTimePreKeyId: null }) as any;
  let n = 0;
  return {
    bundle,
    send: (to: any, text: string) => m.sm.encryptOutgoingMultiDevice('c', [to], text)!,
    read: (wire: string, from: string, id = `m${n++}`, chat = 'c') => m.sm.decryptIncoming(id, chat, from, wire),
    st: m.st,
    signOutAndIn: () => {
      m.st.clearAllE2eeData();
      m.id.renewSignedPreKey();
    },
    name: () => m.id.deviceId(),
  };
}


it('a text saved by an earlier version for another chat is not shown for a new message with the same number', () => {
  const ann = phone(), ben = phone();
  ben.st.cachePlaintext('5', 'from another chat');
  expect(ben.read(ann.send(ben.bundle(), 'hello'), ann.name(), '5')).toBe('hello');
  expect(ben.read('HC2:x', ann.name(), '5')).toBe('hello');
});
it('a text saved by an earlier version for this message stays, and the chat goes on', () => {
  const ann = phone(), ben = phone();
  const first = ann.send(ben.bundle(), 'one');
  ben.read(first, ann.name(), '5');
  ben.st.forgetPlaintext(['5']); ben.st.cachePlaintext('5', 'one'); // as an earlier version left it
  expect(ben.read(first, ann.name(), '5')).toBe('one');
  expect(ben.st.isUnproven('5', 'c')).toBe(false);
  expect(ben.read(ann.send(ben.bundle(), 'two'), ann.name())).toBe('two');
  expect(ann.read(ben.send(ann.bundle(), 'three'), ben.name())).toBe('three');
  ben.st.cachePlaintext('6', 'mine');
  expect(ben.read(ben.send(ann.bundle(), 'mine'), ben.name(), '6')).toBe('mine');
});
it('1,500 unread open when read oldest first, even after the newest one was tried', () => {
  const ann = phone(), ben = phone();
  const wires = Array.from({ length: 1500 }, (_, i) => ann.send(ben.bundle(), `t${i}`));
  expect(ben.read(wires[1499]!, ann.name(), 'n1499')).toMatch(/^🔒/);
  expect(wires.every((w, i) => ben.read(w, ann.name(), `n${i}`) === `t${i}`)).toBe(true);
}, 30_000);

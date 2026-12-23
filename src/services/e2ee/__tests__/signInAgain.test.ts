/* eslint-disable @typescript-eslint/no-explicit-any */
/** One-to-one chats when a phone signs out and in again: same phone, same identity, but its sessions are gone. */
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
    read: (wire: string, from: string) => m.sm.decryptIncoming(`m${n++}`, 'c', from, wire),
    signOutAndIn: () => {
      m.st.clearAllE2eeData();
      m.id.renewSignedPreKey();
    },
    name: () => m.id.deviceId(),
  };
}

function chat() {
  const ann = phone();
  const ben = phone();
  expect(ben.read(ann.send(ben.bundle(), 'one'), ann.name())).toBe('one');
  expect(ann.read(ben.send(ann.bundle(), 'two'), ben.name())).toBe('two');
  expect(ben.read(ann.send(ben.bundle(), 'three'), ann.name())).toBe('three');
  return { ann, ben };
}

it('reads what a friend sends after signing in again, and both keep talking', () => {
  const { ann, ben } = chat();
  const before = ben.bundle();
  ben.signOutAndIn();
  expect(ben.bundle().deviceId).toBe(before.deviceId);
  expect(ben.bundle().identityKey).toBe(before.identityKey);
  expect(ben.bundle().signedPreKeyId).toBeGreaterThan(before.signedPreKeyId);
  for (let i = 0; i < 3; i++) {
    expect(ben.read(ann.send(ben.bundle(), `to ben ${i}`), ann.name())).toBe(`to ben ${i}`);
    expect(ann.read(ben.send(ann.bundle(), `to ann ${i}`), ben.name())).toBe(`to ann ${i}`);
  }
});
it('also when the phone that signed in again writes first', () => {
  const { ann, ben } = chat();
  ben.signOutAndIn();
  expect(ann.read(ben.send(ann.bundle(), 'back'), ben.name())).toBe('back');
  expect(ben.read(ann.send(ben.bundle(), 'welcome'), ann.name())).toBe('welcome');
  expect(ann.read(ben.send(ann.bundle(), 'thanks'), ben.name())).toBe('thanks');
});
it('a message sent before the sign-out still opens when it arrives late', () => {
  const { ann, ben } = chat();
  const late = ben.send(ann.bundle(), 'late');
  ben.signOutAndIn();
  const next = ann.send(ben.bundle(), 'hello');
  expect(ann.read(late, ben.name())).toBe('late');
  expect(ben.read(next, ann.name())).toBe('hello');
  expect(ann.read(ben.send(ann.bundle(), 'fine'), ben.name())).toBe('fine');
});
it('nothing restarts while nobody signs out', () => {
  const { ann, ben } = chat();
  const wire = ann.send(ben.bundle(), 'x');
  expect(JSON.parse(atob(wire.slice(4))).x).toBeUndefined();
});
it('a friend who only ever read our messages notices too', () => {
  const ann = phone();
  const ben = phone();
  expect(ann.read(ben.send(ann.bundle(), 'hello'), ben.name())).toBe('hello');
  ben.signOutAndIn();
  expect(ben.read(ann.send(ben.bundle(), 'my first answer'), ann.name())).toBe('my first answer');
});
it('answering does not restart the session the friend started', () => {
  const ann = phone();
  const ben = phone();
  ann.read(ben.send(ann.bundle(), 'hello'), ben.name());
  expect(JSON.parse(atob(ann.send(ben.bundle(), 'hi').slice(4))).x).toBeUndefined();
});

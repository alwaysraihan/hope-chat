const mockDisk = new Map<string, Map<string, string>>();
let mockKey = '';
jest.mock('react-native', () => ({ NativeModules: { HopeChatSecure: { storeKey: () => mockKey } } }));
jest.mock('react-native-mmkv', () => ({
  createMMKV: ({ id, encryptionKey = '' }: { id: string; encryptionKey?: string }) => {
    const file = `${id}|${encryptionKey}`; // another key: nothing readable
    if (!mockDisk.has(file)) mockDisk.set(file, new Map());
    const m = mockDisk.get(file)!;
    return {
      getString: (k: string) => m.get(k), getBoolean: () => undefined, set: (k: string, v: string) => void m.set(k, v),
      getAllKeys: () => [...m.keys()], clearAll: () => m.clear(), trim: () => undefined,
    };
  },
}));
const fresh = () => {
  let open!: typeof import('../secureStore').openSecureStore;
  jest.isolateModules(() => { open = require('../secureStore').openSecureStore; });
  return open;
};
beforeEach(() => { mockDisk.clear(); mockKey = 'k1'; });

it('moves existing keys into the locked store once, and empties the plain one', () => {
  mockDisk.set('ids|', new Map([['identity_priv', 'secret']]));
  expect(fresh()('ids').getString('identity_priv')).toBe('secret');
  expect(mockDisk.get('ids|')!.size).toBe(0);
  fresh()('ids').set('n', '2');
  expect(fresh()('ids').getString('n')).toBe('2');
});
it('without the phone key: a plain store keeps working, a locked one is never opened', () => {
  mockKey = '';
  fresh()('ids').set('a', '1');
  expect(fresh()('ids').getString('a')).toBe('1');
  mockKey = 'k1';
  expect(fresh()('ids').getString('a')).toBe('1');
  mockKey = '';
  expect(() => fresh()('ids')).toThrow('secure-store-unavailable');
  mockKey = 'k1';
  expect(fresh()('ids').getString('a')).toBe('1');
});
it('a phone that lost its key starts like a new install instead of failing forever', () => {
  fresh()('ids').set('a', '1');
  mockKey = 'k2';
  expect(fresh()('ids').getString('a')).toBeUndefined();
  fresh()('ids').set('a', '2');
  expect(fresh()('ids').getString('a')).toBe('2');
});

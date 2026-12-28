import { x25519 } from '@noble/curves/ed25519.js';
const mockDisk = new Map<string, Map<string, string>>();
let mockDevices: any[] | null = [];
const mockBundles = jest.fn();
jest.mock('react-native', () => ({ NativeModules: {}, Platform: { OS: 'ios' }, AppState: { addEventListener: () => undefined } }));
jest.mock('react-native-mmkv', () => ({
  createMMKV: ({ id }: { id: string }) => {
    if (!mockDisk.has(id)) mockDisk.set(id, new Map());
    const m = mockDisk.get(id)!;
    return { getString: (k: string) => m.get(k), getBoolean: () => undefined, set: (k: string, v: string) => void m.set(k, String(v)), remove: (k: string) => m.delete(k), clearAll: () => m.clear(), getAllKeys: () => [...m.keys()], trim: () => undefined };
  },
}));
jest.mock('../groupSenderKeys', () => ({ fetchMemberDevices: async (_t: string, [u]: string[]) => (mockDevices ? { [u!]: mockDevices } : null) }));
jest.mock('../keyDirectory', () => ({ fetchPeerBundles: (...a: unknown[]) => mockBundles(...a) }));
import { peerEncryption, peerSupportsMedia, sealDirectMessage, cachedPeerBundles, resolvePeerKeys } from '../peerSession';
import { saveSession } from '../sessionStore';
import { acknowledgeSecurityCode, securityCodeChanged } from '../safetyNumber';
import { ed25519 } from '@noble/curves/ed25519.js';

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
function phone(id: string, protocol = 4) {
  const sign = ed25519.utils.randomSecretKey();
  const spk = x25519.getPublicKey(x25519.utils.randomSecretKey());
  return {
    deviceId: id, protocol, identityKey: b64(x25519.getPublicKey(x25519.utils.randomSecretKey())), signingKey: b64(ed25519.getPublicKey(sign)),
    signedPreKeyId: 1, signedPreKey: b64(spk), signedPreKeySig: b64(ed25519.sign(spk, sign)),
  };
}
const use = (...list: any[]) => { mockDevices = list; mockBundles.mockResolvedValue(list); };
let now = Date.now();
beforeAll(() => { jest.spyOn(Date, 'now').mockImplementation(() => now); });

it('follows a contact to their new phone, and says their code changed', async () => {
  use(phone('old'));
  expect((await sealDirectMessage('t', '1', 'ben', 'hi')).kind).toBe('sealed');
  expect(securityCodeChanged('ben')).toBe(false);
  use(phone('new'));
  now += 11 * 60_000;
  const r = await sealDirectMessage('t', '1', 'ben', 'hi again');
  expect(r.kind).toBe('sealed');
  expect(cachedPeerBundles('ben').map(b => b.deviceId)).toEqual(['new']);
  expect(securityCodeChanged('ben')).toBe(true);
  acknowledgeSecurityCode('ben');
  expect(securityCodeChanged('ben')).toBe(false);
});
it('files are encrypted only when every phone can open them, and an update is noticed', async () => {
  const old = phone('a', 3);
  use(old, phone('b', 4));
  expect(await peerSupportsMedia('t', '2', 'cat')).toBe(false);
  use({ ...old, protocol: 4 }, mockDevices![1]);
  now += 11 * 60_000;
  expect(await peerSupportsMedia('t', '2', 'cat')).toBe(true);
  expect(securityCodeChanged('cat')).toBe(false);
});
it('no network: keeps using the phones it knows', async () => {
  mockDevices = null;
  now += 11 * 60_000;
  expect((await sealDirectMessage('t', '1', 'ben', 'offline')).kind).toBe('sealed');
});
it('answers encrypted when the contact wrote encrypted, although an old install of theirs is still listed', async () => {
  const now4 = phone('now', 4);
  const left = { ...phone('left'), protocol: null };
  use(now4, left);
  expect((await sealDirectMessage('t', '7', 'dan', 'first')).kind).toBe('legacy');
  saveSession('7', 'now', { rootKey: 'x' } as any); // what reading their encrypted message leaves behind
  expect(await resolvePeerKeys('t', '7', 'dan')).toMatchObject({ mode: 'e2ee', bundle: { deviceId: 'now' } });
  expect(cachedPeerBundles('dan').map(b => b.deviceId)).toEqual(['now']);
});
it('chat info: an old install that only cannot open files does not make the messages "not encrypted"', async () => {
  use(phone('n', 4), phone('o', 3));
  expect(await peerEncryption('t', '8', 'eve')).toBe('messages');
  expect(mockBundles).not.toHaveBeenCalledWith('t', 'eve');
  expect((await sealDirectMessage('t', '8', 'eve', 'hi')).kind).toBe('sealed');
  use(phone('n', 4), { ...phone('x'), protocol: null });
  expect(await peerEncryption('t', '9', 'fay')).toBe('mixed');
  expect((await sealDirectMessage('t', '9', 'fay', 'hi')).kind).toBe('legacy');
  use(phone('n', 4));
  expect(await peerEncryption('t', '10', 'gus')).toBe('all');
  mockDevices = null;
  expect(await peerEncryption('t', '11', 'hal')).toBe(null);
});

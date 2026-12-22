import {
  __setStoreForTests, attemptUnlock, cooldownRemainingMs, formatCountdown, hashSecret, hideChat, isChatHidden,
  isChatInMainList, isChatLocked, isChatUnlocked, isValidPasscode, isWeakPasscode, matchesSecretCode,
  pauseSecondsForFails, registerFailure, removeChatLock, setChatLock, setSecretCode, triesLeft, unhideChat,
  clearSecretCodeAndUnhideAll, lockLeaveChatsSessions, updateChatLock, verifySecret, NO_ATTEMPTS, type KV,
} from '../chatLock';

jest.mock('react-native-mmkv', () => ({ createMMKV: jest.fn() }));

const mem = (): KV & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getString: k => data.get(k), set: (k, v) => void data.set(k, v), remove: k => data.delete(k) };
};

describe('cool-down logic', () => {
  it('pauses 30s, 1m, 5m after each 5 wrong tries', () => {
    expect([4, 5, 10, 15, 20].map(pauseSecondsForFails)).toEqual([0, 30, 60, 300, 300]);
  });
  it('counts tries left and sets the pause', () => {
    let a = NO_ATTEMPTS;
    for (let i = 0; i < 3; i++) a = registerFailure(a, 1000);
    expect(triesLeft(a)).toBe(2);
    a = registerFailure(registerFailure(a, 1000), 1000);
    expect(cooldownRemainingMs(a, 1000)).toBe(30000);
    expect(cooldownRemainingMs(a, 40000)).toBe(0);
    expect(triesLeft(a)).toBe(5);
  });
  it('formats the countdown', () => {
    expect(formatCountdown(30000)).toBe('0:30');
    expect(formatCountdown(61000)).toBe('1:01');
  });
});

describe('passcode rules and hashing', () => {
  it('validates length and digits', () => {
    expect(isValidPasscode('1234')).toBe(true);
    expect(isValidPasscode('123')).toBe(false);
    expect(isValidPasscode('1234567')).toBe(false);
    expect(isValidPasscode('12a4')).toBe(false);
    expect(isWeakPasscode('1111')).toBe(true);
    expect(isWeakPasscode('1234')).toBe(true);
    expect(isWeakPasscode('4096')).toBe(false);
  });
  it('salts and never keeps the plain code', () => {
    const a = hashSecret('4096');
    const b = hashSecret('4096');
    expect(a.hash).not.toBe(b.hash);
    expect(a.hash).not.toContain('4096');
    expect(verifySecret('4096', a)).toBe(true);
    expect(verifySecret('4097', a)).toBe(false);
  });
});

describe('locks, hidden chats and secret code', () => {
  beforeEach(() => __setStoreForTests(mem()));
  it('locks, unlocks with a pause after 5 wrong tries, and removes', () => {
    setChatLock('c1', '4096');
    expect(isChatLocked('c1')).toBe(true);
    expect(isChatLocked('c2')).toBe(false);
    expect(isChatUnlocked('c1', Date.now() + 10 * 60000)).toBe(false);
    const now = 1_000_000;
    let r: any;
    for (let i = 0; i < 5; i++) r = attemptUnlock('c1', '0000', now);
    expect(r).toMatchObject({ ok: false, paused: true, remainingMs: 30000 });
    expect(attemptUnlock('c1', '4096', now + 1000)).toMatchObject({ ok: false, paused: true });
    expect(attemptUnlock('c1', '4096', now + 31000)).toEqual({ ok: true });
    expect(isChatUnlocked('c1', now + 32000)).toBe(true);
    removeChatLock('c1');
    expect(isChatLocked('c1')).toBe(false);
  });
  it('closes only "When I leave Chats" locks on leaving Chats', () => {
    setChatLock('c1', '4096');
    setChatLock('c2', '4097');
    updateChatLock('c1', { autoLock: -1 });
    const now = Date.now();
    expect(attemptUnlock('c1', '4096', now)).toEqual({ ok: true });
    expect(attemptUnlock('c2', '4097', now)).toEqual({ ok: true });
    expect(isChatUnlocked('c1', now + 60 * 60000)).toBe(true);
    lockLeaveChatsSessions();
    expect(isChatUnlocked('c1', now)).toBe(false);
    expect(isChatUnlocked('c2', now)).toBe(true);
  });
  it('honours show-in-main-list', () => {
    setChatLock('c1', '4096');
    expect(isChatInMainList('c1')).toBe(true);
    updateChatLock('c1', { showInList: false });
    expect(isChatInMainList('c1')).toBe(false);
  });
  it('hides chats and matches only the exact secret code', () => {
    hideChat('h1');
    expect(isChatHidden('h1')).toBe(true);
    expect(matchesSecretCode('open sesame')).toBe(false);
    setSecretCode('open sesame');
    expect(matchesSecretCode('open sesame')).toBe(true);
    expect(matchesSecretCode('open sesam')).toBe(false);
    unhideChat('h1');
    expect(isChatHidden('h1')).toBe(false);
    hideChat('h2');
    clearSecretCodeAndUnhideAll();
    expect(isChatHidden('h2')).toBe(false);
    expect(matchesSecretCode('open sesame')).toBe(false);
  });
});

describe('keychain hashes and biometrics', () => {
  it('moves the hash out of MMKV and still unlocks', async () => {
    const m = mem();
    __setStoreForTests(m);
    setChatLock('v1:k1', '2580');
    await new Promise(r => setTimeout(r, 0));
    expect(JSON.parse(m.data.get('locks_v1')!)['v1:k1'].hash).toBe('');
    expect(attemptUnlock('v1:k1', '2580').ok).toBe(true);
    expect(attemptUnlock('v1:k1', '0000').ok).toBe(false);
  });
  it('enables and reads back a biometric token', async () => {
    const { enableBiometric, authenticateBiometric, disableBiometric, biometricsAvailable } = require('../chatLock');
    expect(await biometricsAvailable()).toBe(true);
    expect(await enableBiometric('k2')).toBe(true);
    expect((await authenticateBiometric('k2', 'Unlock')).ok).toBe(true);
    await disableBiometric('k2');
    expect((await authenticateBiometric('k2', 'Unlock')).ok).toBe(false);
  });
});

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Every way a message can fail to decrypt ends in a clear, final state — never
 * raw ciphertext, never "Decrypting…" forever — and the recoverable ones
 * (lost first message, peer reinstall, both sides starting at once, sender with
 * several devices) recover on their own.
 */
jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, any>>();
  let n = 0;
  return {
    createMMKV: ({ id }: { id: string }) => {
      // Each isolated module registry is its own "device": give it its own store.
      const key = `${id}#${n++}`;
      if (!stores.has(key)) stores.set(key, new Map());
      const m = stores.get(key)!;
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

import {
  CANNOT_DECRYPT_TEXT,
  DECRYPTING_TEXT,
  NOT_FOR_DEVICE_TEXT,
  WAITING_FOR_KEY_TEXT,
  __resetFinalized,
  countTransientDecrypts,
  finalizePendingDecrypts,
  isDecryptPlaceholder,
  localizeDecryptPlaceholder,
  settledPlaceholder,
} from '../decryptState';

type Dev = {
  sm: typeof import('../secureMessaging');
  id: typeof import('../identity');
  cc: typeof import('../conversationCrypto');
  gc: typeof import('../groupConversationCrypto');
};

function device(): Dev {
  let d!: Dev;
  jest.isolateModules(() => {
    d = {
      sm: require('../secureMessaging'),
      id: require('../identity'),
      cc: require('../conversationCrypto'),
      gc: require('../groupConversationCrypto'),
    };
  });
  return d;
}

const CHAT = 'chat-1';
const bundle = (d: Dev): any => ({ ...d.id.publicBundle(), protocol: 3 });
let seq = 0;
const mid = () => `m${++seq}`;

/** `from` seals for every device in `to`; returns the wire. */
function send(from: Dev, to: Dev[], text: string): string {
  const wire = from.sm.encryptOutgoingMultiDevice(CHAT, to.map(bundle), text);
  if (!wire) throw new Error('seal failed');
  return wire;
}
/** `to` opens a wire; `hint` is the peer device the app has cached. */
function read(to: Dev, wire: string, hint: Dev, id = mid()): string {
  return to.sm.decryptIncoming(id, CHAT, hint.id.deviceId(), wire);
}

beforeEach(() => {
  __resetFinalized();
});

describe('HC2 recoverable cases', () => {
  it('a lost first message does not block the rest (header repeats until the peer answers)', () => {
    const a = device();
    const b = device();
    send(a, [b], 'first — never delivered');
    const second = send(a, [b], 'second');
    expect(read(b, second, a)).toBe('second');
    // B answers; A reads it; A's next envelope no longer needs the header.
    expect(read(a, send(b, [a], 'hi back'), b)).toBe('hi back');
    expect(read(b, send(a, [b], 'third'), a)).toBe('third');
  });

  it('a peer that reinstalled (new device) is read through its new header', () => {
    const a = device();
    const b = device();
    expect(read(b, send(a, [b], 'one'), a)).toBe('one');
    expect(read(a, send(b, [a], 'two'), b)).toBe('two');
    const a2 = device(); // reinstall: new identity, new device id
    // B's cached device for A is still the old one: the header names the new one.
    expect(read(b, send(a2, [b], 'after reinstall'), a)).toBe('after reinstall');
    expect(read(a2, send(b, [a2], 'welcome back'), b)).toBe('welcome back');
  });

  it('uses the sender device carried in the envelope, not just the cached one', () => {
    const a1 = device();
    const a2 = device(); // same person, second device
    const b = device();
    expect(read(b, send(a2, [b], 'from tablet'), a1)).toBe('from tablet');
    expect(read(a2, send(b, [a1, a2], 'reply to both'), b)).toBe('reply to both');
    // No X3DH header any more: only `d` tells B which session to use.
    expect(read(b, send(a2, [b], 'tablet again'), a1)).toBe('tablet again');
  });

  it('both sides starting at once settle on one session', () => {
    const a = device();
    const b = device();
    const fromA = send(a, [b], 'A first');
    const fromB = send(b, [a], 'B first');
    expect(read(b, fromA, a)).toBe('A first');
    expect(read(a, fromB, b)).toBe('B first');
    // Order matters for which side adopts which; both orders must keep working.
    expect(read(b, send(a, [b], 'A again'), a)).toBe('A again');
    expect(read(a, send(b, [a], 'B again'), b)).toBe('B again');
    expect(read(b, send(a, [b], 'A third'), a)).toBe('A third');
  });

  it('a replay of an old first message cannot replace a session that moved on', () => {
    const a = device();
    const b = device();
    const first = send(a, [b], 'first');
    expect(read(b, first, a, 'x1')).toBe('first');
    expect(read(a, send(b, [a], 'ack'), b)).toBe('ack');
    // Same envelope under a new id (cache miss): keys are spent, so it fails…
    expect(read(b, first, a, 'x1-replay')).toBe(CANNOT_DECRYPT_TEXT);
    // …and the live session still works.
    expect(read(b, send(a, [b], 'still fine'), a)).toBe('still fine');
  });
});

describe('HC2 final states', () => {
  it('a message sealed only for other devices says so', () => {
    const a = device();
    const b = device();
    const other = device();
    const wire = send(a, [other], 'not for b');
    expect(read(b, wire, a)).toBe(NOT_FOR_DEVICE_TEXT);
  });

  it('a corrupted envelope gives the final text, and repeat renders are memoized', () => {
    const a = device();
    const b = device();
    const id = mid();
    expect(read(b, 'HC2:!!!not-base64', a, id)).toBe(CANNOT_DECRYPT_TEXT);
    expect(read(b, 'HC2:!!!not-base64', a, id)).toBe(CANNOT_DECRYPT_TEXT);
  });

  it('a session lost on the reader side ends in a clear state, not a spinner', () => {
    const a = device();
    const b = device();
    expect(read(b, send(a, [b], 'one'), a)).toBe('one');
    expect(read(a, send(b, [a], 'ack'), b)).toBe('ack');
    const bReinstalled = device(); // same person, state wiped, new device id
    const wire = send(a, [b], 'sealed for the old install');
    const out = read(bReinstalled, wire, a);
    expect(out).toBe(NOT_FOR_DEVICE_TEXT);
    expect(out.startsWith('HC2:')).toBe(false);
  });
});

describe('legacy HC1 / HCG1', () => {
  it('HC1 with the wrong key never returns the envelope', () => {
    const d = device();
    const right = d.cc.deriveConversationMessageKey('1', '2', 'c');
    const wrong = d.cc.deriveConversationMessageKey('1', '3', 'c');
    const wire = d.cc.encryptMessagePayload('hello', right);
    expect(d.sm.decryptIncoming(mid(), 'c', '', wire, { dm: wrong })).toBe(CANNOT_DECRYPT_TEXT);
    expect(d.sm.decryptIncoming(mid(), 'c', '', wire, { dm: right })).toBe('hello');
  });

  it('HC1/HCG1 with no key yet is the transient placeholder', () => {
    const d = device();
    expect(d.sm.decryptIncoming(mid(), 'c', '', 'HC1:abcd')).toBe(DECRYPTING_TEXT);
    expect(d.sm.decryptIncoming(mid(), 'g', '', 'HCG1:abcd')).toBe(DECRYPTING_TEXT);
  });

  it('HCG1 with a key that does not open it gives the final text', () => {
    const d = device();
    const wire = d.gc.encryptGroupMessage('hi group', d.gc.deriveStableGroupKey('g1'));
    expect(d.sm.decryptIncoming(mid(), 'g2', '', wire, { group: d.gc.deriveStableGroupKey('g2') })).toBe(
      CANNOT_DECRYPT_TEXT,
    );
  });
});

describe('HCG2 sender key not here', () => {
  it('is transient first, then "waiting", and stays final across re-maps', () => {
    const d = device();
    const out = d.sm.decryptIncoming('g-m1', 'grp', '', 'HCG2:eyJ9', undefined, { senderUserId: '7' });
    expect(out).toBe(DECRYPTING_TEXT);
    const list = [{ _id: 'g-m1', text: out, pendingCipherText: 'HCG2:eyJ9' }];
    expect(countTransientDecrypts(list)).toBe(1);
    const done = finalizePendingDecrypts(list);
    expect(done[0]!.text).toBe(WAITING_FOR_KEY_TEXT);
    expect(done[0]!.pendingCipherText).toBe('HCG2:eyJ9'); // a late key still opens it
    expect(countTransientDecrypts(done)).toBe(0);
    // No change -> same array (no re-render, no loop).
    expect(finalizePendingDecrypts(done)).toBe(done);
    // A poll re-maps the message: it does not go back to "Decrypting…".
    expect(settledPlaceholder('g-m1', DECRYPTING_TEXT, 'HCG2:eyJ9')).toBe(WAITING_FOR_KEY_TEXT);
    expect(settledPlaceholder('other', DECRYPTING_TEXT, 'HCG2:eyJ9')).toBe(DECRYPTING_TEXT);
  });

  it('a non-HCG2 cipher finalizes to "can\'t decrypt"', () => {
    const done = finalizePendingDecrypts([{ _id: 'x', text: DECRYPTING_TEXT, pendingCipherText: 'HCG1:zz' }]);
    expect(done[0]!.text).toBe(CANNOT_DECRYPT_TEXT);
  });
});

describe('placeholder text', () => {
  it('is recognised and has Bangla', () => {
    for (const t of [DECRYPTING_TEXT, WAITING_FOR_KEY_TEXT, CANNOT_DECRYPT_TEXT, NOT_FOR_DEVICE_TEXT]) {
      expect(isDecryptPlaceholder(t)).toBe(true);
      expect(localizeDecryptPlaceholder(t, 'bn')).not.toBe(t);
      expect(localizeDecryptPlaceholder(t, 'en')).toBe(t);
    }
    expect(isDecryptPlaceholder('🔒 my own text')).toBe(false);
  });
});

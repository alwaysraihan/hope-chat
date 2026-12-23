import { x25519 } from '@noble/curves/ed25519.js';
import { CallKeyExchange } from '../callKeys';

let clock = 0;
beforeEach(() => { clock = 0; });

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
type Phone = { id: string; ex: CallKeyExchange; keys: Map<string, string>; enabled: boolean; secure: boolean };

/** A call where every note goes through `wire`, which stands for the server: it may read, drop or change it. */
function call(ids: string[], opts: { room?: (id: string) => string; wire?: (from: string, note: Uint8Array) => Uint8Array | null; directory?: (id: string) => string | undefined } = {}) {
  const priv = new Map(ids.map(id => [id, x25519.utils.randomSecretKey()]));
  const phones = new Map<string, Phone>();
  const pending: Promise<void>[] = [];
  const notes: string[] = [];
  for (const id of ids) {
    const p = { id, keys: new Map(), enabled: false, secure: false } as unknown as Phone;
    p.ex = new CallKeyExchange({
      room: opts.room?.(id) ?? 'ana-room-ben',
      me: { userId: id, deviceId: `${id}-phone`, identityPrivate: priv.get(id)! },
      identityOf: async (u, d) => opts.directory?.(u) ?? (d === `${u}-phone` ? b64(x25519.getPublicKey(priv.get(u)!)) : null),
      send: note => {
        const out = opts.wire ? opts.wire(id, note) : note;
        notes.push(new TextDecoder().decode(note));
        if (out) for (const q of phones.values()) if (q !== p) pending.push(Promise.resolve().then(() => q.ex.receive(id, out)));
      },
      setMediaKey: (u, k) => void p.keys.set(u, b64(k)),
      setEnabled: on => void (p.enabled = on),
      onChange: s => void (p.secure = s),
    }, () => clock);
    phones.set(id, p);
  }
  const settle = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const join = async (present: string[]) => {
    for (const id of present) await phones.get(id)!.ex.setPeople(present.filter(x => x !== id));
    await settle();
  };
  return { phones, join, settle, notes, get: (id: string) => phones.get(id)! };
}

it('two phones get each other\'s key, and the server never sees one', async () => {
  const c = call(['ana', 'ben']);
  await c.get('ana').ex.allow(true);
  await c.get('ben').ex.allow(true);
  await c.join(['ana', 'ben']);
  const [a, b] = [c.get('ana'), c.get('ben')];
  expect(a.secure && b.secure && a.enabled && b.enabled).toBe(true);
  expect(a.keys.get('ben')).toBe(b.keys.get('ben'));
  expect(b.keys.get('ana')).toBe(a.keys.get('ana'));
  expect(a.keys.get('ana')).not.toBe(a.keys.get('ben'));
  for (const k of [...a.keys.values()]) expect(c.notes.join()).not.toContain(k);
});
it('works for a group, and someone joining later', async () => {
  const c = call(['ana', 'ben', 'cat']);
  for (const p of c.phones.values()) await p.ex.allow(true);
  await c.join(['ana', 'ben']);
  await c.join(['ana', 'ben', 'cat']);
  for (const p of c.phones.values()) {
    expect(p.secure).toBe(true);
    for (const q of c.phones.values()) expect(p.keys.get(q.id)).toBe(q.keys.get(q.id));
  }
});
it('stays off with someone whose app cannot do it, and turns off when one is about to join', async () => {
  const c = call(['ana', 'ben', 'old']);
  await c.get('ana').ex.allow(true);
  await c.get('ben').ex.allow(true);
  await c.join(['ana', 'ben']);
  await c.get('ana').ex.allow(false);
  expect(c.get('ana').enabled).toBe(false);
  // Listed as able, but never answers: given a few seconds, never called encrypted.
  const d = call(['ana', 'old']);
  await d.get('ana').ex.allow(true);
  await d.join(['ana', 'old']);
  expect(d.get('ana').secure).toBe(false);
  clock = 9000;
  d.get('ana').ex.retry();
  await d.get('ana').ex.setPeople(['old']);
  expect(d.get('ana').enabled).toBe(false);
});
it('a server that swaps in its own key gets nothing and the call never counts as encrypted', async () => {
  const evil = b64(x25519.getPublicKey(x25519.utils.randomSecretKey()));
  const c = call(['ana', 'ben'], {
    wire: (_f, note) => {
      const m = JSON.parse(new TextDecoder().decode(note));
      return new TextEncoder().encode(JSON.stringify({ ...m, e: evil }));
    },
  });
  for (const p of c.phones.values()) await p.ex.allow(true);
  await c.join(['ana', 'ben']);
  expect(c.get('ana').secure || c.get('ben').secure).toBe(false);
  expect(c.get('ana').keys.has('ben') || c.get('ben').keys.has('ana')).toBe(false);
});
it('a phone claiming to be someone else, or notes from another call, are refused', async () => {
  const wrong = b64(x25519.getPublicKey(x25519.utils.randomSecretKey()));
  const c = call(['ana', 'ben'], { directory: id => (id === 'ben' ? wrong : undefined) });
  const other = call(['ana', 'ben'], { room: id => `room-of-${id}` });
  for (const x of [c, other]) {
    for (const p of x.phones.values()) await p.ex.allow(true);
    await x.join(['ana', 'ben']);
    expect(x.get('ana').secure).toBe(false);
  }
});
it('is encrypted before the other person joins, and stays so while a third one joins', async () => {
  const c = call(['ana', 'ben', 'cat']);
  const seen: boolean[] = [];
  for (const p of c.phones.values()) await p.ex.allow(true);
  expect(c.get('ana').enabled).toBe(true);
  await c.join(['ana', 'ben']);
  seen.push(c.get('ana').enabled);
  await c.get('ana').ex.setPeople(['ben', 'cat']);
  seen.push(c.get('ana').enabled);
  expect(seen).toEqual([true, true]);
});
it('a lost first note is repeated', async () => {
  let drop = true;
  const c = call(['ana', 'ben'], { wire: (_f, n) => (drop ? null : n) });
  for (const p of c.phones.values()) await p.ex.allow(true);
  await c.join(['ana', 'ben']);
  expect(c.get('ana').secure).toBe(false);
  drop = false;
  c.get('ana').ex.retry();
  await c.settle();
  c.get('ben').ex.retry();
  await c.settle();
  expect(c.get('ana').secure && c.get('ben').secure).toBe(true);
});

/**
 * End-to-end encrypted calls: how the phones in a call give each other their media keys.
 *
 * Every phone makes a random key for its own sound and picture, new for each call. It hands that key to each other
 * phone sealed with a secret made from (like X3DH) both phones' long-term chat identity keys and both phones' one-call
 * keys. The identity keys are the ones the security code covers, so the server passes these notes along but can neither
 * read them nor pretend to be one of the phones; the one-call keys are forgotten afterwards.
 *
 * Notes travel on the call's own data channel:
 *   hello  { t:'h', d: device, e: one-call public key }
 *   key    { t:'k', to: user, d: device, e: sender's one-call key, r: receiver's one-call key, n: nonce, c: sealed media key }
 *
 * Encryption is on from the start when everyone's phones are known to support it (`allow`), and goes off again if
 * someone in the call has not shown within a few seconds that they really can open it. That matters: HopeChat up to 1.x
 * ends the call when it receives an encrypted track.
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { publicKeyOf, sharedSecret } from './curve';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, randomBytes } from '@noble/hashes/utils.js';

const te = new TextEncoder();
const td = new TextDecoder();
const enc = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const dec = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export type CallKeyDeps = {
  room: string;
  me: { userId: string; deviceId: string; identityPrivate: Uint8Array };
  /** Public identity key of that phone, from the chat's key list; null when it is not a phone of that person. */
  identityOf(userId: string, deviceId: string): Promise<string | null>;
  send(note: Uint8Array): void;
  setMediaKey(userId: string, key: Uint8Array): Promise<void> | void;
  setEnabled(on: boolean): Promise<void> | void;
  /** True while everyone's keys are in place and our own media is encrypted. */
  onChange(on: boolean): void;
};

type Peer = { since: number; changes: number; eph?: string; identity?: string; hasTheirs: boolean; sentMine: boolean };

/** How long someone may take to answer before the call falls back to ordinary encryption. */
const GRACE_MS = 8000;
/** A phone gets a new one-call key only by rejoining. Without a limit, altered notes could keep two phones answering forever. */
const MAX_KEY_CHANGES = 6;

export class CallKeyExchange {
  private readonly eph = randomBytes(32);
  private readonly ephPub = enc(publicKeyOf(this.eph));
  private readonly myKey = randomBytes(32);
  private readonly peers = new Map<string, Peer>();
  private on = false;
  private allowed = false;
  private closed = false;
  private work: Promise<void> = Promise.resolve();

  constructor(private readonly d: CallKeyDeps, private readonly now: () => number = Date.now) {}

  /** Everyone who may join is known to have an app that opens encrypted calls. */
  allow(yes: boolean): Promise<void> {
    this.allowed = yes;
    if (yes) this.hello();
    return this.update();
  }

  /** The people in the call now, without us. */
  setPeople(ids: string[]): Promise<void> {
    for (const id of [...this.peers.keys()]) if (!ids.includes(id)) this.peers.delete(id);
    let joined = false;
    for (const id of ids) {
      if (!this.peers.has(id)) {
        this.peers.set(id, { since: this.now(), changes: 0, hasTheirs: false, sentMine: false });
        joined = true;
      }
    }
    if (joined) this.hello();
    return this.update();
  }

  /** Repeat until everyone answered: a note sent while the other phone was still connecting is lost. */
  retry(): void {
    if (!this.allowed || [...this.peers.values()].every(p => p.hasTheirs && p.sentMine)) return;
    this.hello();
    void this.update();
  }

  close(): void {
    this.closed = true;
    this.eph.fill(0);
    this.myKey.fill(0);
  }

  private hello(): void {
    if (!this.closed && this.allowed) this.d.send(te.encode(JSON.stringify({ t: 'h', d: this.d.me.deviceId, e: this.ephPub })));
  }

  async receive(from: string, note: Uint8Array): Promise<void> {
    if (this.closed || from === this.d.me.userId) return;
    try {
      const m = JSON.parse(td.decode(note)) as Record<string, string>;
      if (m.t === 'h') await this.onHello(from, m);
      else if (m.t === 'k' && m.to === this.d.me.userId) await this.onKey(from, m);
    } catch {
      // Damaged or forged: ignored, so that person simply never counts as ready.
    }
  }

  private async onHello(from: string, m: Record<string, string>): Promise<void> {
    if (!this.allowed) return;
    const identity = await this.d.identityOf(from, String(m.d));
    if (!identity || this.closed || dec(String(m.e)).length !== 32) return;
    const p = this.peers.get(from) ?? { since: this.now(), changes: 0, hasTheirs: false, sentMine: false };
    this.peers.set(from, p);
    const isNew = p.eph !== m.e;
    if (isNew && ++p.changes > MAX_KEY_CHANGES) return;
    if (isNew) Object.assign(p, { eph: String(m.e), identity, hasTheirs: false });
    const nonce = randomBytes(24);
    const sealed = xchacha20poly1305(this.secret(from, p, true), nonce).encrypt(this.myKey);
    this.d.send(te.encode(JSON.stringify({ t: 'k', to: from, d: this.d.me.deviceId, e: this.ephPub, r: p.eph, n: enc(nonce), c: enc(sealed) })));
    p.sentMine = true;
    if (isNew) this.hello(); // they may have joined after our first one
    await this.update();
  }

  private async onKey(from: string, m: Record<string, string>): Promise<void> {
    // Their hello never reached us: this note names the same phone and key.
    if (this.peers.get(from)?.eph !== m.e) await this.onHello(from, m);
    const p = this.peers.get(from);
    if (!p?.eph || p.eph !== m.e || m.r !== this.ephPub) return;
    const key = xchacha20poly1305(this.secret(from, p, false), dec(m.n!)).decrypt(dec(m.c!));
    await this.d.setMediaKey(from, key);
    p.hasTheirs = true;
    await this.update();
  }

  /** One secret per direction. Order inside: caller-independent, always "sender, receiver". */
  private secret(peer: string, p: Peer, sending: boolean): Uint8Array {
    const theirEph = dec(p.eph!);
    const theirId = dec(p.identity!);
    const mineWithTheirs = sharedSecret(this.d.me.identityPrivate, theirEph);
    const theirsWithMine = sharedSecret(this.eph, theirId);
    const parts = [
      sharedSecret(this.eph, theirEph),
      ...(sending ? [mineWithTheirs, theirsWithMine] : [theirsWithMine, mineWithTheirs]),
    ];
    const ends = [`${this.d.me.userId}|${this.ephPub}`, `${peer}|${p.eph}`];
    if (!sending) ends.reverse();
    return hkdf(sha256, concatBytes(...parts), te.encode(this.d.room), te.encode(`hopechat-call-v1|${ends.join('|')}`), 32);
  }

  /** Serialised: switching encryption re-publishes the tracks, which must not overlap. */
  private update(): Promise<void> {
    this.work = this.work.then(async () => {
      if (this.closed) return;
      const all = [...this.peers.values()];
      const ready = (p: Peer) => p.hasTheirs && p.sentMine;
      const on = this.allowed && all.every(p => ready(p) || this.now() - p.since < GRACE_MS);
      if (on !== this.on) {
        if (on) await this.d.setMediaKey(this.d.me.userId, this.myKey);
        await this.d.setEnabled(on);
        this.on = on;
      }
      this.d.onChange(this.on && all.length > 0 && all.every(ready));
    }).catch(() => undefined);
    return this.work;
  }
}

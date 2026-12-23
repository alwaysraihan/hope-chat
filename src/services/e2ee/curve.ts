/**
 * X25519 and Ed25519 for every encryption step. The phone's own crypto library does the work where it can (iPhone, and
 * Android 13 or later), many times faster than JavaScript: that is what keeps a first message to a large group, or a
 * long unread chat, from freezing the screen. Otherwise the JavaScript version gives the same answers.
 */
import { NativeModules } from 'react-native';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';

type Native = {
  /** Shared secret, base64; "" when refused or not available. */
  curveShared(priv: string, pub: string): string;
  /** 1 valid, 0 not valid, -1 not available. */
  curveVerify(signature: string, message: string, pub: string): number;
};
const enc = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const dec = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

const BASE = new Uint8Array(32);
BASE[0] = 9;

let native: Native | null | undefined;
/** Used only after it has given the published answer to a published question (RFC 7748, section 6.1). */
function lib(): Native | null {
  if (native !== undefined) return native;
  native = null;
  try {
    const n = NativeModules.HopeChatSecure as Partial<Native> | undefined;
    const alice = 'dwdtCnMYpX08FsFyUbJmRd9ML4frwJkqsXf7pR25LCo=';
    if (n?.curveShared && n.curveShared(alice, enc(BASE)) === 'hSDwCYkwp1R0i33ctD73Wg2/Og0mOBr066SpjqqbTmo=') native = n as Native;
  } catch {
    native = null;
  }
  return native;
}

/** Throws for a public key that would give a secret anyone can guess. */
export function sharedSecret(priv: Uint8Array, pub: Uint8Array): Uint8Array {
  const out = lib()?.curveShared(enc(priv), enc(pub));
  const bytes = out ? dec(out) : null;
  if (bytes?.length === 32 && bytes.some(b => b !== 0)) return bytes;
  return x25519.getSharedSecret(priv, pub);
}

export function publicKeyOf(priv: Uint8Array): Uint8Array {
  return sharedSecret(priv, BASE);
}

export function verifySignature(signature: Uint8Array, message: Uint8Array, pub: Uint8Array): boolean {
  const answer = lib()?.curveVerify(enc(signature), enc(message), enc(pub)) ?? -1;
  return answer === -1 ? ed25519.verify(signature, message, pub) : answer === 1;
}

/**
 * The master key — "log in on any device and read your history", without the
 * server ever being able to read a message.
 *
 * THE DESIGN
 * ----------
 * A single random 32-byte MASTER KEY encrypts everything the user must not
 * lose: the message archive and their identity material.
 *
 *     masterKey   = 32 random bytes, generated once on the device
 *     wrappedKey  = encrypt(masterKey, PBKDF2(passphrase, salt))
 *
 * Only `wrappedKey` goes to the server. It holds the locked box and never the
 * key to it, so it can hand the box to any device the user signs into — which
 * is precisely what removes data loss — while remaining unable to open it.
 *
 * This is the standard construction: Signal's Secure Value Recovery, 1Password,
 * and Bitwarden all work this way. It is the only way to have both properties
 * at once, and it is why the passphrase is the one secret that matters.
 *
 * WHY THE MASTER KEY IS SEPARATE FROM THE PASSPHRASE
 * Wrapping a stable master key (rather than encrypting data with the passphrase
 * directly) means changing the passphrase is a cheap RE-WRAP of 32 bytes, not a
 * re-encryption of the entire history. A password change is then instant, and
 * every device stays able to decrypt.
 *
 * RECOVERY
 * The master key is wrapped a SECOND time under a one-time recovery code, so a
 * forgotten passphrase is not the end of the user's history. Both wrappings
 * protect the same key; either one opens it.
 */
import { NativeModules } from 'react-native';
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { randomBytes } from '@noble/hashes/utils.js';

import { API_BASE_URL } from '../../config/env';
import { b64, unb64 } from './identity';

/**
 * PBKDF2-HMAC-SHA256, run by the phone's own crypto library: well under a second, against half a minute of frozen screen
 * for a memory-hard function in JavaScript. The recovery code is far too long to guess in any case.
 */
const ROUNDS = 1_000_000;

type Native = { stretch(secret: string, salt: string, rounds: number): Promise<string> };
async function wrappingKey(secret: string, salt: string, rounds: number): Promise<Uint8Array> {
  return unb64(await (NativeModules.HopeChatSecure as Native).stretch(secret, salt, rounds));
}

async function wrap(masterKey: Uint8Array, secret: string, rounds = ROUNDS): Promise<{ wrapped: string; salt: string }> {
  const salt = b64(randomBytes(16));
  const nonce = randomBytes(24);
  const ct = xchacha20poly1305(await wrappingKey(secret, salt, rounds), nonce).encrypt(masterKey);
  return { wrapped: b64(new Uint8Array([...nonce, ...ct])), salt };
}

/** Null for a wrong passphrase: the seal does not open. */
async function unwrap(wrapped: string, salt: string, secret: string, rounds: number): Promise<Uint8Array | null> {
  const kek = await wrappingKey(secret, salt, rounds);
  try {
    const packed = unb64(wrapped);
    return xchacha20poly1305(kek, packed.slice(0, 24)).decrypt(packed.slice(24));
  } catch {
    return null;
  }
}

/** A one-time 48-digit recovery code. ~159 bits — far stronger than a passphrase. */
export function generateRecoveryCode(): string {
  const bytes = randomBytes(20);
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  const digits = (n % 10n ** 48n).toString().padStart(48, '0');
  return (digits.match(/.{1,4}/g) ?? []).join('-');
}

export type VaultBlob = {
  wrappedKey: string;
  kdfSalt: string;
  kdfParams: string;
  recoveryWrappedKey?: string | null;
  recoverySalt?: string | null;
  version?: number;
};

/** People type codes grouped or not, and passphrases with whatever Unicode form their keyboard makes. */
const plainCode = (code: string) => code.replace(/[\s-]/g, '');
const plainPhrase = (phrase: string) => phrase.normalize('NFKC');

/**
 * Protect the history key with a passphrase and a fresh recovery code. The code is returned ONCE: neither this phone nor
 * the server keeps it in a form that can be read. Used for the first passphrase and for changing it.
 */
export async function createVault(
  masterKey: Uint8Array, keyId: string, passphrase: string,
): Promise<{ vault: VaultBlob; recoveryCode: string }> {
  const recoveryCode = generateRecoveryCode();
  const primary = await wrap(masterKey, plainPhrase(passphrase));
  const recovery = await wrap(masterKey, plainCode(recoveryCode));
  return {
    recoveryCode,
    vault: {
      wrappedKey: primary.wrapped,
      kdfSalt: primary.salt,
      kdfParams: JSON.stringify({ kdf: 'pbkdf2-sha256', i: ROUNDS, keyId }),
      recoveryWrappedKey: recovery.wrapped,
      recoverySalt: recovery.salt,
      version: 2,
    },
  };
}

/** A new backup code for the same password: the old code stops working. */
export async function renewCode(vault: VaultBlob, masterKey: Uint8Array): Promise<{ vault: VaultBlob; recoveryCode: string }> {
  const recoveryCode = generateRecoveryCode();
  const rounds = Number(JSON.parse(vault.kdfParams).i) || ROUNDS;
  const recovery = await wrap(masterKey, plainCode(recoveryCode), rounds);
  return { recoveryCode, vault: { ...vault, recoveryWrappedKey: recovery.wrapped, recoverySalt: recovery.salt } };
}

/** Which history key this vault protects. */
export function vaultKeyId(vault: VaultBlob): string {
  try {
    return String(JSON.parse(vault.kdfParams).keyId ?? '');
  } catch {
    return '';
  }
}

/** On any phone: the history key, from the passphrase or the recovery code. */
export async function openVault(
  vault: VaultBlob, secret: string, mode: 'passphrase' | 'recovery' = 'passphrase',
): Promise<Uint8Array | null> {
  const rounds = Number(JSON.parse(vault.kdfParams).i) || ROUNDS;
  if (mode === 'passphrase') return unwrap(vault.wrappedKey, vault.kdfSalt, plainPhrase(secret), rounds);
  if (!vault.recoveryWrappedKey || !vault.recoverySalt) return null;
  return unwrap(vault.recoveryWrappedKey, vault.recoverySalt, plainCode(secret), rounds);
}

function auth(token: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token.replace(/^Bearer\s+/i, '').trim()}`,
  };
}

/** "taken": another phone set a password first, and replacing it would lock that phone's messages away. */
export async function putVault(token: string, vault: VaultBlob): Promise<boolean | 'taken'> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/e2ee/vault`, {
      method: 'PUT',
      headers: auth(token),
      body: JSON.stringify(vault),
    });
    return res.status === 409 ? 'taken' : res.ok;
  } catch {
    return false;
  }
}

/** Password and code both lost: throws the backup away on the server, so a new one can begin. */
export async function deleteVault(token: string): Promise<boolean> {
  try {
    return (await fetch(`${API_BASE_URL}/api/v1/e2ee/vault`, { method: 'DELETE', headers: auth(token) })).ok;
  } catch {
    return false;
  }
}

/** Null: no passphrase set. Undefined: could not ask. */
export async function fetchVault(token: string): Promise<VaultBlob | null | undefined> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/e2ee/vault`, { headers: auth(token) });
    if (res.status === 404) return null;
    if (!res.ok) return undefined;
    return ((await res.json())?.responseObject as VaultBlob) ?? null;
  } catch {
    return undefined;
  }
}

/**
 * What the iOS Notification Service Extension needs to read HC2 (1:1) and HCG2
 * (group) messages, so a banner shows the message while the app is closed.
 *
 * READ-ONLY BY DESIGN. The ratchet's keys are single-use and the extension is a
 * separate process: if it advanced a session, the app would lose its place and
 * the chat would stop decrypting. So the app writes a COPY of the receiving
 * side of each session; the extension derives the one message key in memory,
 * shows the text and saves nothing. The app later decrypts the same message from
 * its own, untouched state. Nothing that could send (sending chains, our own
 * group keys, the signing key) is in the copy.
 *
 * The native side (HopeChatKeyVault.swift) encrypts it with a key kept in the
 * keychain, readable only after the phone's first unlock and only on this
 * phone. It is removed on logout and while previews are off.
 */
import { AppState, NativeModules, Platform } from 'react-native';
import { openSecureStore } from '../e2ee/secureStore';

import type { RatchetState } from '../e2ee/doubleRatchet';
import { b64, deviceId, getOrCreateSignedPreKey, heldOneTimePreKeys, identityPrivateKey } from '../e2ee/identity';
import type { SenderKeyState } from '../e2ee/senderKey';

type Vault = { save(json: string): void; clear(): void };
const vault = (): Vault | undefined => NativeModules.HopeChatKeyVault as Vault | undefined;

const STORES = ['hopechat-e2ee-sessions-v1', 'hopechat-e2ee-senderkeys-v1', 'hopechat-e2ee-identity-v1'] as const;

type ReadSession = Pick<RatchetState, 'rootKey' | 'dhPriv' | 'peerDhPub' | 'recvChain' | 'recvCount'>;

export type NseKeySnapshot = {
  v: 1;
  device: string;
  identity: string;
  spkId: number;
  spk: string;
  otp: Record<string, string>;
  /** "<chatId>:<their device>" -> receiving half of the session. */
  dm: Record<string, ReadSession>;
  /** "<chatId>:<their device>" -> the X3DH key our current session came from. */
  origin: Record<string, string>;
  /** "<groupId>:<sender>:<keyId>" -> that sender's chain. */
  group: Record<string, { chain: string; n: number }>;
};

function parse<T>(raw: string | undefined): T | null {
  try {
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function buildNseKeySnapshot(): NseKeySnapshot {
  const spk = getOrCreateSignedPreKey();
  const out: NseKeySnapshot = {
    v: 1, device: deviceId(), identity: b64(identityPrivateKey()), spkId: spk.id, spk: spk.priv,
    otp: {}, dm: {}, origin: {}, group: {},
  };
  for (const k of heldOneTimePreKeys()) out.otp[String(k.id)] = k.priv;

  const sessions = openSecureStore(STORES[0]);
  for (const key of sessions.getAllKeys()) {
    // "skd-…" sessions only carry group keys between phones, never a message.
    if (/^[so]:skd-/.test(key)) continue;
    if (key.startsWith('s:')) {
      const s = parse<RatchetState>(sessions.getString(key));
      if (s) {
        out.dm[key.slice(2)] = {
          rootKey: s.rootKey, dhPriv: s.dhPriv, peerDhPub: s.peerDhPub, recvChain: s.recvChain, recvCount: s.recvCount,
        };
      }
    } else if (key.startsWith('o:')) {
      const v = sessions.getString(key);
      if (v) out.origin[key.slice(2)] = v;
    }
  }

  const groups = openSecureStore(STORES[1]);
  for (const key of groups.getAllKeys()) {
    if (!key.startsWith('peer:')) continue;
    const s = parse<SenderKeyState>(groups.getString(key));
    if (s) out.group[key.slice(5)] = { chain: s.chainKey, n: s.counter };
  }
  return out;
}

let enabled = false;
let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function flush(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!enabled) return;
  try {
    vault()?.save(JSON.stringify(buildNseKeySnapshot()));
  } catch {
    // The banner falls back to "New message"; the chat itself is unaffected.
  }
}

/** Many keys change together (a page of messages): one copy for all of them. */
function schedule(): void {
  if (enabled && !timer) timer = setTimeout(flush, 500);
}

/** On: signed in with previews on. Off: the copy is deleted. iOS only. */
export function setNseKeySharing(on: boolean): void {
  if (Platform.OS !== 'ios' || !vault()) return;
  enabled = on;
  if (!on) {
    if (timer) clearTimeout(timer);
    timer = null;
    vault()?.clear();
    return;
  }
  if (!started) {
    started = true;
    for (const id of STORES) openSecureStore(id).addOnValueChangedListener(schedule);
    AppState.addEventListener('change', s => {
      if (s !== 'active' && timer) flush();
    });
  }
  flush();
}

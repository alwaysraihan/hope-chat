/**
 * savedAccounts — accounts remembered on this device for "Continue as {name}".
 *
 * Storage: ONE JSON entry in the OS secure store (iOS Keychain / Android
 * Keystore-backed) via react-native-keychain, device-only and unlocked-only.
 * The session blob (token + user) is the same shape HopeChat already persists,
 * so restoring is just setHopenitySession(blob). The API issues a single
 * access token (no refresh token), so an expired token falls back to the
 * normal login with the identifier prefilled.
 *
 * "Remove from this device" deletes the entry and leaves a tombstone so the
 * account is never offered again (including the shared Hopenity card) until
 * the user signs in to it again.
 *
 * All writes are serialised so concurrent saves can't clobber each other.
 */
import { Platform } from 'react-native';
import * as Keychain from 'react-native-keychain';
import {
  avatarFromBlob,
  displayNameFromBlob,
  userIdFromBlob,
  type HopenityPersistedUserBlob,
} from './hopenitySharedAuth';

const SERVICE = 'hopechat-saved-accounts-v1';
/** A sixth account takes the place of the one used longest ago. */
export const MAX_ACCOUNTS = 5;

export type SavedAccount = {
  userId: string;
  name: string;
  avatar: string | null;
  /** email / username / phone to prefill the login form if the token expired. */
  identifier: string;
  blob: HopenityPersistedUserBlob;
  savedAt: number;
};

type Vault = { accounts: SavedAccount[]; removed: string[] };

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
}

async function readVault(toWrite = false): Promise<Vault> {
  let got: Awaited<ReturnType<typeof Keychain.getGenericPassword>> = false;
  try {
    got = await Keychain.getGenericPassword({ service: SERVICE });
  } catch (e) {
    // The iPhone refuses for a moment (locked). Writing now would leave only the newest account.
    if (toWrite && Platform.OS === 'ios') throw e;
  }
  try {
    if (!got) return { accounts: [], removed: [] };
    const v = JSON.parse(got.password) as Partial<Vault>;
    return {
      accounts: Array.isArray(v.accounts) ? v.accounts : [],
      removed: Array.isArray(v.removed) ? v.removed : [],
    };
  } catch {
    return { accounts: [], removed: [] };
  }
}

async function writeVault(v: Vault): Promise<void> {
  await Keychain.setGenericPassword('accounts', JSON.stringify(v), {
    service: SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export function identifierFromBlob(b: HopenityPersistedUserBlob): string {
  const u = (b.user ?? {}) as Record<string, unknown>;
  for (const k of ['email', 'username', 'phone_number', 'phoneNumber', 'phone']) {
    const v = u[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

/** Newest first. */
export async function listSavedAccounts(): Promise<SavedAccount[]> {
  const v = await readVault();
  return [...v.accounts].sort((a, b) => b.savedAt - a.savedAt).slice(0, MAX_ACCOUNTS);
}

/** The saved session of one account, if this phone still has it. */
export async function savedBlobFor(userId: string): Promise<HopenityPersistedUserBlob | null> {
  const v = await readVault();
  return v.accounts.find(a => a.userId === userId)?.blob ?? null;
}

/** Save or refresh the account for a successful login. Clears its removal tombstone. */
export function saveAccountFromBlob(
  blob: HopenityPersistedUserBlob | null,
): Promise<void> {
  if (!blob || typeof blob.token !== 'string' || !blob.token) {
    return Promise.resolve();
  }
  const userId = userIdFromBlob(blob);
  if (userId === 'me') return Promise.resolve(); // no stable identity to key on
  return serial(async () => {
    const v = await readVault(true);
    const prev = v.accounts.find(a => a.userId === userId);
    const entry: SavedAccount = {
      userId,
      name: displayNameFromBlob(blob),
      avatar: avatarFromBlob(blob),
      identifier: identifierFromBlob(blob) || prev?.identifier || '',
      blob,
      savedAt: Date.now(),
    };
    const others = v.accounts.filter(a => a.userId !== userId).sort((a, b) => b.savedAt - a.savedAt);
    const accounts = [entry, ...others].slice(
      0,
      MAX_ACCOUNTS,
    );
    await writeVault({
      accounts,
      removed: v.removed.filter(id => id !== userId),
    });
  });
}

/** Forget an account on this device for good (until the next sign-in to it). */
export function removeSavedAccount(userId: string): Promise<void> {
  if (!userId) return Promise.resolve();
  return serial(async () => {
    const v = await readVault(true);
    await writeVault({
      accounts: v.accounts.filter(a => a.userId !== userId),
      removed: v.removed.includes(userId) ? v.removed : [...v.removed, userId],
    });
  });
}

export async function isAccountRemoved(userId: string): Promise<boolean> {
  const v = await readVault();
  return v.removed.includes(userId);
}

/** Test/maintenance helper. */
export function clearAllSavedAccounts(): Promise<void> {
  return serial(async () => {
    await Keychain.resetGenericPassword({ service: SERVICE });
  });
}

/**
 * One phone, two people. A normal log out wipes the phone, but a sign-in can also end by itself (it expired, or Hopenity
 * signed out), and that keeps everything for the same person to come back to. When somebody else signs in instead, their
 * chats and their backup must never meet what the first person left here.
 */
import { createMMKV, type MMKV } from 'react-native-mmkv';

import type { HopenityPersistedUserBlob } from './hopenitySharedAuth';
import { userIdFromBlob } from './hopenitySharedAuth';
import { normalizeHopenityPersistedBlob } from './hopenitySessionNormalize';
import { historyOwner, putAsideUnsaved } from './e2ee/archive';
import { clearTimers } from './disappearing';
import { wipeAccountData } from './logout';

let kv: MMKV | null = null;
const store = () => (kv ??= createMMKV({ id: 'hopechat-account-v1' }));

/** Every name the sign-in gives this person: it can hold only some of them, and that must not look like somebody else. */
function namesOf(blob: HopenityPersistedUserBlob): string[] {
  const u = (blob.user ?? {}) as Record<string, unknown>;
  const ids = [userIdFromBlob(blob), u.user_id, u.userId, u.id, u._id].filter(v => v != null && v !== '' && v !== 'me').map(String);
  const email = typeof u.email === 'string' && u.email.includes('@') ? [u.email.trim().toLowerCase()] : [];
  return [...new Set([...ids, ...email])];
}

export function beforeSignIn(raw: HopenityPersistedUserBlob | null): void {
  try {
    const blob = normalizeHopenityPersistedBlob(raw);
    if (!blob?.token) return;
    const names = namesOf(blob);
    if (names.length === 0) return;
    const known = JSON.parse(store().getString('owner') ?? '[]') as string[];
    const same = known.some(n => names.includes(n));
    // Before this version nobody noted the owner: then the history key on the phone says who it was.
    const before = known.length > 0 ? (same ? null : known) : [historyOwner(names)].filter((n): n is string => !!n);
    if (before?.length) {
      before.forEach(putAsideUnsaved); // given back when that person signs in here again
      wipeAccountData();
      clearTimers();
    }
    store().set('owner', JSON.stringify(same ? [...new Set([...known, ...names])] : names));
  } catch (e) {
    console.warn('[account] change', String((e as Error)?.message ?? e));
  }
}

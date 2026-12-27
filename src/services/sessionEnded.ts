/**
 * The server answered 401 to a request. That does not always mean the person must log in again:
 *  - the answer can belong to the account that was signed in a moment ago;
 *  - Hopenity may have renewed the login meanwhile, and the newer one works;
 *  - one refusal can be a hiccup.
 * Only a login that is still in use and is refused twice, with no newer one on the phone, signs the person out.
 */
import { store } from '../redux/store';
import { clearAuth, setHopenitySession } from '../redux/features/auth/authSlice';
import { getOwnAccount } from './chatPrefs';
import { validateHopeChatAccessToken } from './chatService';
import { readPersistedHopenityUser, userIdFromBlob } from './hopenitySharedAuth';
import { normalizeHopenityPersistedBlob } from './hopenitySessionNormalize';
import { forgetSession, markRefused } from './ownSession';

const AGAIN_MS = 1500;
const checking = new Set<string>();
const inUse = (token: string) => store.getState().auth.token === token;

/** Resolves to true when the person was signed out. */
export async function sessionRefused(token: string): Promise<boolean> {
  if (!inUse(token) || checking.has(token)) return false;
  checking.add(token);
  try {
    const me = userIdFromBlob(store.getState().auth.hopenityBlob);
    const newer = normalizeHopenityPersistedBlob(readPersistedHopenityUser());
    if (newer?.token && newer.token !== token && me !== 'me' && userIdFromBlob(newer) === me) {
      const works = (await validateHopeChatAccessToken(newer.token)) === 'valid';
      if (!inUse(token)) return false;
      if (works) {
        store.dispatch(setHopenitySession({ blob: newer }));
        return false;
      }
    }
    await new Promise(r => setTimeout(() => r(undefined), AGAIN_MS));
    if (!inUse(token) || (await validateHopeChatAccessToken(token)) !== 'unauthorized' || !inUse(token)) return false;
    endSession(token);
    return true;
  } finally {
    checking.delete(token);
  }
}

/** Signs out for good, and keeps the account on the sign-in screen: its password opens it again. */
export function endSession(token: string): void {
  if (!inUse(token)) return;
  markRefused(token);
  // Following Hopenity stays on: a new login there opens HopeChat again. A chosen account has nobody to renew it.
  if (getOwnAccount()) forgetSession();
  store.dispatch(clearAuth());
}

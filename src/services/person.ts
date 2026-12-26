import { API_BASE_URL } from '../config/env';
import { isVerifiedUser } from './accountPhoto';

export type Person = { id: string; name: string; username: string | null; image: string | null; verified: boolean };

/** Someone's name and photo from the server. 'none' = no such person, 'failed' = could not ask. */
export async function fetchPerson(idOrUsername: string, token: string | null): Promise<Person | 'none' | 'failed'> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
  const key = encodeURIComponent(idOrUsername);
  try {
    // Links hold an id or a username.
    for (const path of [key, `username/${key}`]) {
      const res = await fetch(`${API_BASE_URL}/api/v1/users/${path}`, { headers });
      if (res.status === 429 || res.status >= 500) return 'failed';
      const u = res.ok ? (await res.json())?.responseObject : null;
      if (u?.user_id != null && u.name) {
        return { id: String(u.user_id), name: String(u.name), username: u.username || null, image: u.image || null, verified: isVerifiedUser(u) };
      }
    }
    return 'none';
  } catch {
    return 'failed';
  }
}

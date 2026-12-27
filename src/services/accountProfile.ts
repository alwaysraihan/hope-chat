/** The signed-in person's name, photo and badge as the server has them now. Hopenity's saved copy can be old. */
import { createMMKV } from 'react-native-mmkv';
import { API_BASE_URL } from '../config/env';
import { isVerifiedUser, photoOf } from './accountPhoto';

export type FreshProfile = { userId: string; displayName: string | null; avatarUrl: string | null; isVerified: boolean };

const kv = createMMKV({ id: 'hopechat-account-profile-v1' });

/** `userId` is the id this app uses for the account; the answer is kept under it. */
export async function fetchAccountProfile(token: string, userId: string): Promise<FreshProfile | null> {
  try {
    const res = await fetch(`${API_BASE_URL.replace(/\/+$/, '')}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const body = await res.json();
    const u = body?.data?.user ?? body?.data ?? body?.user;
    if (!u || typeof u !== 'object' || (u.name == null && u.image === undefined)) return null;
    const fresh: FreshProfile = {
      userId,
      displayName: typeof u.name === 'string' && u.name.trim() ? u.name.trim() : null,
      avatarUrl: photoOf(u),
      isVerified: isVerifiedUser(u),
    };
    kv.set(userId, JSON.stringify(fresh));
    return fresh;
  } catch {
    return null;
  }
}

/** The last answer for this account, so the photo is there before the network is. */
export function savedAccountProfile(userId: string): FreshProfile | null {
  try {
    const raw = kv.getString(userId);
    return raw ? (JSON.parse(raw) as FreshProfile) : null;
  } catch {
    return null;
  }
}

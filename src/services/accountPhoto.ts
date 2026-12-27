import { resolveImageUrl } from '../utils/cdn';

const PHOTO_FIELDS = ['profile_image', 'profile_photo', 'avatar', 'avatar_url', 'image', 'photo', 'photo_url'] as const;

/** The first photo a Hopenity user record really has, as a full address. Records leave some fields empty. */
export function photoOf(user: unknown): string | null {
  if (!user || typeof user !== 'object') return null;
  const u = user as Record<string, unknown>;
  for (const f of PHOTO_FIELDS) {
    const v = u[f];
    const url = typeof v === 'string' ? resolveImageUrl(v, Number(u.cdn_no) || null) : '';
    if (/^https?:/i.test(url)) return url;
  }
  return null;
}

/** Older records only carry `verification_status`. */
export function isVerifiedUser(user: unknown): boolean {
  const u = (user ?? {}) as Record<string, unknown>;
  return !!(u.is_verified || u.verified || u.isVerified) || String(u.verification_status ?? '').toUpperCase() === 'VERIFIED';
}

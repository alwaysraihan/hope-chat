import { API_BASE_URL } from '../config/env';

export type DaySlot = { start: string; end: string };
export type WeeklySchedule = Partial<Record<
  'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday',
  DaySlot[]
>>;

export type PremiumCallProfile = {
  isEnabled: boolean;
  anytime: boolean;
  expertise: string[];
  bio: string;
  price5min: number | null;
  price10min: number | null;
  price30min: number | null;
  price60min: number | null;
  hopeWishPrice: number | null;
  weeklySchedule: WeeklySchedule;
  /** IANA timezone of the creator (e.g. "Asia/Dhaka"). Stored so callers can
   *  convert schedule times into their own timezone. */
  timezone?: string | null;
};

export type CancelRequestStatus = 'NONE' | 'REQUESTED' | 'APPROVED' | 'REJECTED';

export type CallBooking = {
  id: number;
  calleeId: string;
  callerId: string;
  isHopeWish: boolean;
  durationMinutes: number;
  totalAmount: number;
  platformFee: number;
  calleePayout: number;
  status:
    | 'PENDING'
    | 'CONFIRMED'
    | 'IN_CALL'
    | 'COMPLETED'
    | 'CANCELLED'
    | 'NO_SHOW'
    /** Ended by a participant — read-only history, never "active". */
    | 'CLOSED';
  scheduledAt: string;
  completedAt: string | null;
  chatThreadId: number | null;
  callerNote: string | null;
  noteAccepted: boolean;
  messagingEnabled: boolean;
  callType?: 'single' | 'group';
  closedAt?: string | null;
  closedBy?: string | null;
  cancelStatus?: CancelRequestStatus;
  cancelRequestedBy?: string | null;
  cancelReason?: string | null;
  refundedAmount?: number | null;
  refundedAt?: string | null;
  /** Names and photos, when the server sends them. */
  caller?: BookingPerson | null;
  callee?: BookingPerson | null;
};

export type BookingPerson = { id: string; name: string | null; avatarUrl: string | null };

function bearer(token: string) {
  return `Bearer ${token.replace(/^Bearer\s+/i, '').trim()}`;
}

const BASE = `${API_BASE_URL}/api/v1/premium-calls`;

export async function fetchMyPremiumProfile(
  token: string,
): Promise<{ profile: PremiumCallProfile | null; serverError: boolean }> {
  try {
    const res = await fetch(`${BASE}/profile/me`, {
      headers: { Authorization: bearer(token) },
    });
    // 404 = user has no profile yet (new creator) — normal state, no error
    if (res.status === 404) return { profile: null, serverError: false };
    // 500 = backend service is down — flag so the UI can warn the user
    if (res.status >= 500) return { profile: null, serverError: true };
    if (!res.ok) return { profile: null, serverError: false };
    const json = await res.json().catch(() => null);
    const profile = json?.responseObject ?? null;
    return { profile, serverError: false };
  } catch {
    return { profile: null, serverError: false };
  }
}

export async function fetchUserPremiumProfile(userId: string): Promise<PremiumCallProfile | null> {
  try {
    const res = await fetch(`${BASE}/profile/${encodeURIComponent(userId)}`);
    if (!res.ok) return null;
    const json = await res.json();
    return json?.responseObject ?? null;
  } catch {
    return null;
  }
}

export type PublicPerson = { cover: string | null; bio: string; followers: number; location: string | null };

/** Their public Hopenity profile: cover photo, bio, followers. Null when it can't be read. */
export async function fetchPublicPerson(userId: string, token?: string | null): Promise<PublicPerson | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/users/${encodeURIComponent(userId)}`, token ? { headers: { Authorization: bearer(token) } } : undefined);
    if (!res.ok) return null;
    return mapPublicPerson((await res.json())?.responseObject);
  } catch {
    return null;
  }
}

export function mapPublicPerson(u: any): PublicPerson | null {
  if (!u) return null;
  const covers = Array.isArray(u.cover_photos) ? u.cover_photos : [];
  return {
    cover: covers.find((x: unknown) => typeof x === 'string' && x.startsWith('http')) ?? null,
    bio: typeof u.bio === 'string' ? u.bio.trim() : '',
    followers: Number(u.followers_count) > 0 ? Number(u.followers_count) : 0,
    location: typeof u.location === 'string' && u.location.trim() ? u.location.trim() : null,
  };
}

export async function savePremiumProfile(
  profile: Partial<PremiumCallProfile>,
  token: string,
): Promise<{ ok: boolean; message: string | null; status: number }> {
  try {
    const res = await fetch(`${BASE}/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: bearer(token) },
      body: JSON.stringify(profile),
    });
    if (res.ok) return { ok: true, message: null, status: res.status };
    const json = await res.json().catch(() => null);
    const message: string | null =
      (json?.message ?? json?.error ?? null) as string | null;
    return { ok: false, message, status: res.status };
  } catch {
    return { ok: false, message: null, status: 0 };
  }
}

export type BookingResult =
  | { ok: true;  bookingId: number; totalAmount: number; chatThreadId: number | null }
  | { ok: false; status: number; message: string | null; insufficientBalance: boolean; requiredUSD: number | null };

export async function createBooking(payload: {
  calleeId: string;
  durationMinutes: number;
  scheduledAt: string;
  isHopeWish: boolean;
  callerNote?: string;
  topic?: string;
  agenda?: string;
  callType?: 'single' | 'group';
}, token: string): Promise<BookingResult> {
  try {
    const res = await fetch(`${BASE}/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: bearer(token) },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.responseObject) {
      const obj = json.responseObject;
      return {
        ok: true,
        bookingId: obj.id ?? obj.bookingId,
        totalAmount: obj.totalAmount ?? 0,
        chatThreadId: obj.chatThreadId ?? null,
      };
    }
    const message: string | null = json?.message ?? null;
    const lower = (message ?? '').toLowerCase();
    const insufficientBalance =
      res.status === 402 ||
      lower.includes('insufficient') ||
      lower.includes('balance') ||
      lower.includes('not enough');
    const requiredUSD: number | null = json?.responseObject?.requiredAmount ?? json?.requiredAmount ?? null;
    return { ok: false, status: res.status, message, insufficientBalance, requiredUSD };
  } catch {
    return { ok: false, status: 0, message: 'Network error', insufficientBalance: false, requiredUSD: null };
  }
}

/** Create a hosted-payment checkout to top up the wallet by `amountUSD`.
 *  Returns both the checkout URL and the return URL prefix used to detect
 *  payment completion in the WebView (matching Hopenity's flow). */
export async function createWalletTopupCheckout(
  amountUSD: number,
  token: string,
): Promise<{ checkoutUrl: string; returnUrlPrefix: string | null } | null> {
  try {
    const res = await fetch(`${BASE.replace('/premium-calls', '')}/wallet/topup/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: bearer(token) },
      body: JSON.stringify({ amount: amountUSD }),
    });
    const json = await res.json().catch(() => null);
    const checkoutUrl: string | null = json?.responseObject?.checkoutUrl ?? null;
    if (!checkoutUrl) return null;
    return {
      checkoutUrl,
      returnUrlPrefix: json?.responseObject?.returnUrlPrefix ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Wallet balance in USD.
 *
 * The endpoint is named "Bdt" but returns `legacyPaisaToUsdNumber(balance) * 100`
 * — i.e. USD cents — so divide by 100 to get the same unit booking prices use.
 */
/**
 * End a booking. Either participant may close a finished engagement: the thread
 * becomes read-only history and it stops counting as active. No money moves —
 * that is the cancellation flow.
 */
export async function closeBooking(
  bookingId: number,
  token: string,
): Promise<{ ok: boolean; message?: string }> {
  return patchBooking(`${BASE}/bookings/${bookingId}/close`, token);
}

/** Ask an admin to cancel and refund. Either party may request. */
export async function requestBookingCancellation(
  bookingId: number,
  reason: string,
  token: string,
): Promise<{ ok: boolean; message?: string }> {
  return patchBooking(`${BASE}/bookings/${bookingId}/cancel-request`, token, 'POST', {
    reason,
  });
}

/** Report a booking for admin review. */
export async function reportBooking(
  bookingId: number,
  payload: { reason: string; details?: string },
  token: string,
): Promise<{ ok: boolean; message?: string }> {
  return patchBooking(`${BASE}/bookings/${bookingId}/report`, token, 'POST', payload);
}

async function patchBooking(
  url: string,
  token: string,
  method: 'PATCH' | 'POST' = 'PATCH',
  body?: Record<string, unknown>,
): Promise<{ ok: boolean; message?: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: bearer(token) },
      body: JSON.stringify(body ?? {}),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, message: json?.message };
  } catch {
    return { ok: false, message: 'Network error. Please try again.' };
  }
}

export async function fetchWalletBalanceUSD(
  token: string,
): Promise<number | null> {
  try {
    const res = await fetch(`${BASE.replace('/premium-calls', '')}/wallet/balance`, {
      headers: { Authorization: bearer(token) },
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const cents = json?.responseObject?.balanceBdt;
    return typeof cents === 'number' ? cents / 100 : null;
  } catch {
    return null;
  }
}

/**
 * Wait for a PayStation top-up to actually land in the wallet.
 *
 * The gateway redirects back the moment its own page finishes, but the credit
 * is applied server-side when the payment is verified — so retrying a booking
 * immediately hits "insufficient balance" again on a payment that succeeded.
 * Poll until the balance covers the amount, then let the caller retry.
 */
export async function waitForWalletTopup(
  requiredUSD: number,
  token: string,
  opts?: { timeoutMs?: number; intervalMs?: number },
): Promise<boolean> {
  const timeoutMs = opts?.timeoutMs ?? 45_000;
  const intervalMs = opts?.intervalMs ?? 2_000;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const balance = await fetchWalletBalanceUSD(token);
    // Tolerate sub-cent rounding between the gateway and the wallet ledger.
    if (balance != null && balance + 0.005 >= requiredUSD) return true;
    await new Promise<void>(resolve => setTimeout(() => resolve(), intervalMs));
  }
  return false;
}

export async function fetchMyBookings(
  role: 'caller' | 'callee',
  token: string,
): Promise<CallBooking[]> {
  try {
    const res = await fetch(`${BASE}/bookings?role=${role}`, {
      headers: { Authorization: bearer(token) },
    });
    const json = await res.json();
    return json?.responseObject ?? [];
  } catch {
    return [];
  }
}

/**
 * Like fetchMyBookings, but null when the request fails, so a screen can tell
 * "you have no bookings" apart from "we couldn't load them".
 */
export async function fetchMyBookingsOrNull(
  role: 'caller' | 'callee',
  token: string,
): Promise<CallBooking[] | null> {
  try {
    const res = await fetch(`${BASE}/bookings?role=${role}`, {
      headers: { Authorization: bearer(token) },
    });
    if (!res.ok) {
      if (__DEV__) console.warn('[bookings] load failed', role, res.status);
      return null;
    }
    const json = await res.json();
    return Array.isArray(json?.responseObject) ? json.responseObject : [];
  } catch (e) {
    if (__DEV__) console.warn('[bookings] load failed', role, String(e));
    return null;
  }
}

/**
 * One page of my bookings, latest scheduled first. `before` is the cursor of the last one we have.
 * Null when it could not load. A server without paging ignores both and sends everything it has.
 */
export async function fetchBookingsPage(
  role: 'caller' | 'callee',
  token: string,
  limit: number,
  before?: string,
): Promise<CallBooking[] | null> {
  try {
    const q = `role=${role}&limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ''}`;
    const res = await fetch(`${BASE}/bookings?${q}`, { headers: { Authorization: bearer(token) } });
    if (!res.ok) {
      if (__DEV__) console.warn('[bookings] page failed', role, res.status);
      return null;
    }
    const json = await res.json();
    return Array.isArray(json?.responseObject) ? json.responseObject : [];
  } catch (e) {
    if (__DEV__) console.warn('[bookings] page failed', role, String(e));
    return null;
  }
}

export async function fetchAvailableSlots(userId: string, date: string): Promise<{
  profile: PremiumCallProfile;
  existingBookings: { scheduledAt: string; durationMinutes: number }[];
} | null> {
  try {
    const res = await fetch(
      `${BASE}/profile/${encodeURIComponent(userId)}/slots/${encodeURIComponent(date)}`,
    );
    const json = await res.json();
    return json?.responseObject ?? null;
  } catch {
    return null;
  }
}

/** Toggle whether the booking's chat thread has messaging enabled.
 *  The creator (callee) can disable/re-enable the caller's ability to message. */
export async function toggleBookingMessaging(
  bookingId: number,
  enabled: boolean,
  token: string,
): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/bookings/${bookingId}/messaging`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: bearer(token) },
      body: JSON.stringify({ enabled }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function completeBooking(bookingId: number, token: string): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/bookings/${bookingId}/complete`, {
      method: 'PATCH',
      headers: { Authorization: bearer(token) },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function confirmBooking(bookingId: number, token: string): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/bookings/${bookingId}/confirm`, {
      method: 'PATCH',
      headers: { Authorization: bearer(token) },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function rejectBooking(bookingId: number, token: string): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/bookings/${bookingId}/reject`, {
      method: 'PATCH',
      headers: { Authorization: bearer(token) },
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** After its slot ends, a booking stops being "active" even if nobody closed it. */
const ACTIVE_GRACE_MS = 2 * 60 * 60 * 1000;

/**
 * Still needs attention: open status AND its time has not long passed. Bookings
 * nobody closed used to count as active forever ("29 active bookings").
 */
export function isBookingActive(b: Pick<CallBooking, 'status' | 'scheduledAt' | 'durationMinutes' | 'isHopeWish'>, now = Date.now()): boolean {
  if (b.status === 'IN_CALL') return true;
  if (b.status !== 'PENDING' && b.status !== 'CONFIRMED') return false;
  const start = Date.parse(b.scheduledAt);
  if (!Number.isFinite(start)) return true;
  // A Hope Wish is delivered later than its date; give it a week.
  const lengthMs = b.isHopeWish ? 7 * 24 * 60 * 60 * 1000 : Math.max(0, b.durationMinutes) * 60 * 1000;
  return now < start + lengthMs + ACTIVE_GRACE_MS;
}

// ── Booking tab directory ─────────────────────────────────────────────────────

export type PremiumCard = {
  userId: string;
  name: string;
  username: string | null;
  image: string | null;
  verified: boolean;
  bio: string | null;
  expertise: string[];
  anytime: boolean;
  /** Cheapest call price in USD; null when only Hope Wish is offered. */
  fromPrice: number | null;
  hopeWishPrice: number | null;
};

export type PremiumDirectory = {
  version: string;
  categories: { id: number; name: string; nameBn: string | null; emoji: string | null; members: string[] }[];
  profiles: Record<string, PremiumCard>;
  all: string[];
};

/** Public: every bookable premium profile, grouped into admin categories. */
export async function fetchPremiumDirectory(): Promise<PremiumDirectory | null> {
  try {
    const res = await fetch(`${BASE}/directory`);
    if (!res.ok) return null;
    const json = await res.json();
    const d = json?.responseObject;
    return d && Array.isArray(d.all) ? (d as PremiumDirectory) : null;
  } catch {
    return null;
  }
}

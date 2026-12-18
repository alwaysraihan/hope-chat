/** Pure slot maths for the caller booking screens (no React). */
import type { PremiumCallProfile } from '../../../services/premiumCallService';
import { getLocalMidnightAsUTC, getWeekdayInTimezone } from '../../../utils/timezone';

/** "14:30" → "2:30 PM" */
export function fmt12(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr ?? '0', 10);
  const m = parseInt(mStr ?? '0', 10);
  const period = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Generates available time slots for the viewer's selected date.
 *
 * Fully UTC-based algorithm — correct for every timezone on Earth:
 *
 *  1.  Compute the viewer's selected day as a UTC window [dayStartMs, dayEndMs).
 *  2.  Check creator-days for the day BEFORE, the SAME day, and the day AFTER
 *      in the creator's timezone.  This handles all cross-midnight cases — e.g.
 *      when the creator is UTC+12 and the viewer is UTC-12, what looks like
 *      "Monday" to the viewer may overlap with two different creator-days.
 *  3.  For each creator-day found, walk through the creator's schedule slots and
 *      compute each candidate slot's absolute UTC timestamp.
 *  4.  Keep only candidates that fall inside the viewer's day window AND are not
 *      already booked (compared in UTC ms, matching API storage format).
 *  5.  Convert the slot start UTC ms → viewer local HH:MM for display.
 */
export function generateSlots(
  profile: PremiumCallProfile,
  viewerDate: Date,         // new Date(year, month, day) = midnight in viewer local time
  durationMinutes: number,
  existingBookings: { scheduledAt: string; durationMinutes: number }[],
  creatorTz: string,
  viewerTz: string,
): string[] {
  if (!durationMinutes) return [];

  const slotMs = durationMinutes * 60_000;

  // ── Viewer's day window in absolute UTC ms ────────────────────────────────
  const viewerDayStartMs = getLocalMidnightAsUTC(viewerDate, viewerTz);
  const viewerDayEndMs   = viewerDayStartMs + 24 * 3600_000;  // exclusive

  // ── Existing bookings as UTC ms ranges ────────────────────────────────────
  // Keep only bookings that COULD overlap with the viewer's day (±1 day buffer).
  const windowStart = viewerDayStartMs - 24 * 3600_000;
  const windowEnd   = viewerDayEndMs   + 24 * 3600_000;
  const bookedMs = existingBookings
    .map(b => {
      const startMs = new Date(b.scheduledAt).getTime();
      return { start: startMs, end: startMs + b.durationMinutes * 60_000 };
    })
    .filter(r => r.start < windowEnd && r.end > windowStart);

  const isBooked = (startMs: number): boolean =>
    bookedMs.some(r => startMs < r.end && startMs + slotMs > r.start);

  // ── Check creator-days that overlap the viewer's day ─────────────────────
  // weeklySchedule can be null/undefined on older profiles — treat as empty.
  const schedule = (profile.weeklySchedule ?? {}) as Record<string, { start: string; end: string }[]>;
  const seenKeys = new Set<string>();
  const slots: string[] = [];

  for (let shift = -1; shift <= 1; shift++) {
    // A date in the vicinity — used to determine which creator-day to consult
    const probeMs = viewerDayStartMs + shift * 24 * 3600_000 + 12 * 3600_000;
    const probe   = new Date(probeMs);  // noon UTC in the vicinity

    const dayKey = getWeekdayInTimezone(probe, creatorTz);
    const dedupeKey = `${shift}:${dayKey}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const daySlots = schedule[dayKey] ?? [];
    if (!daySlots.length) continue;

    // True midnight UTC for this creator-day
    const creatorMidnightMs = getLocalMidnightAsUTC(probe, creatorTz);

    for (const slot of daySlots) {
      const [sh, sm] = slot.start.split(':').map(Number);
      const [eh, em] = slot.end.split(':').map(Number);
      let curMs = creatorMidnightMs + (sh * 60 + sm) * 60_000;
      const endMs = creatorMidnightMs + (eh * 60 + em) * 60_000;

      while (curMs + slotMs <= endMs) {
        // Only include slots that fall inside the viewer's selected day AND
        // haven't already started (filter past slots for today).
        if (curMs >= viewerDayStartMs && curMs < viewerDayEndMs && curMs > Date.now()) {
          if (!isBooked(curMs)) {
            // Convert UTC ms → viewer local HH:MM
            const viewerMinsFromMidnight =
              Math.round((curMs - viewerDayStartMs) / 60_000);
            const vh = Math.floor(viewerMinsFromMidnight / 60);
            const vm = viewerMinsFromMidnight % 60;
            slots.push(`${String(vh).padStart(2, '0')}:${String(vm).padStart(2, '0')}`);
          }
        }
        curMs += slotMs;
      }
    }
  }

  slots.sort();
  return slots;
}


export type SlotEntry = { time: string; taken: boolean };

/**
 * Every time the creator offers that day, each flagged taken or free. Taken
 * ones stay in the list so the grid can cross them out (prototype `bookcall`).
 */
export function generateSlotsWithTaken(
  profile: PremiumCallProfile,
  viewerDate: Date,
  durationMinutes: number,
  existingBookings: { scheduledAt: string; durationMinutes: number }[],
  creatorTz: string,
  viewerTz: string,
): SlotEntry[] {
  const all = generateSlots(profile, viewerDate, durationMinutes, [], creatorTz, viewerTz);
  const free = new Set(generateSlots(profile, viewerDate, durationMinutes, existingBookings, creatorTz, viewerTz));
  return all.map(time => ({ time, taken: !free.has(time) }));
}

/**
 * Everything the "choose a time" step needs: the creator's profile, the open
 * days, the day's slots (taken ones kept so they can be crossed out), and the
 * soonest free time picked for the user. Logic moved unchanged from the old
 * BookCallScreen.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchAvailableSlots,
  fetchUserPremiumProfile,
  type PremiumCallProfile,
} from '../../../services/premiumCallService';
import { getDeviceTimezone, getLocalMidnightAsUTC, getWeekdayInTimezone } from '../../../utils/timezone';
import { generateSlotsWithTaken, type SlotEntry } from './slots';

export const DURATION_OPTIONS = [
  { minutes: 5, label: '5 min', priceKey: 'price5min' as const },
  { minutes: 15, label: '15 min', priceKey: 'price10min' as const },
  { minutes: 30, label: '30 min', priceKey: 'price30min' as const },
  { minutes: 60, label: '1 hour', priceKey: 'price60min' as const },
];

/** UTC-based ISO date string (used for API calls: the API stores UTC). */
function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function useBookingSlots(targetUserId: string, targetName: string) {
  const today = useMemo(() => new Date(), []);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [profile, setProfile] = useState<PremiumCallProfile | null>(null);
  const [existingBookings, setExistingBookings] = useState<{ scheduledAt: string; durationMinutes: number }[]>([]);
  const [selectedDuration, setSelectedDuration] = useState<number | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(today.getMonth());
  const [calendarYear, setCalendarYear] = useState(today.getFullYear());
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  // Date being looked at inside the full calendar sheet (not yet confirmed).
  const [sheetPickedDate, setSheetPickedDate] = useState<Date | null>(null);
  // True once the user changes the pre-picked soonest time themselves.
  const [pickedManually, setPickedManually] = useState(false);
  const autoSelectedRef = useRef(false);
  const userPickedDateRef = useRef(false);
  const autoAdvanceCountRef = useRef(0);

  const viewerTz = useMemo(() => getDeviceTimezone(), []);
  // Creator tz: saved one, else assume the viewer's (UTC would shift every slot).
  const creatorTz = profile?.timezone ? profile.timezone : viewerTz;

  const selectedDate = useMemo(
    () => (selectedDay ? new Date(calendarYear, calendarMonth, selectedDay) : null),
    [calendarYear, calendarMonth, selectedDay],
  );

  useEffect(() => {
    fetchUserPremiumProfile(targetUserId)
      .then(p => {
        if (p && p.isEnabled) {
          setProfile(p);
          setLoadError(null);
        } else {
          setLoadError(`${targetName} is not currently accepting call bookings.`);
        }
      })
      .catch(() => setLoadError('Could not load booking details. Please check your connection and try again.'))
      .finally(() => setLoading(false));
  }, [targetUserId, targetName]);

  const activeSlotDate = sheetPickedDate ?? selectedDate;

  useEffect(() => {
    if (!profile || !activeSlotDate) return;
    setSlotsLoading(true);
    fetchAvailableSlots(targetUserId, isoDate(activeSlotDate))
      .then(data => { if (data?.existingBookings) setExistingBookings(data.existingBookings); })
      .catch(() => {})
      .finally(() => setSlotsLoading(false));
  }, [activeSlotDate, targetUserId, profile]);

  const slotEntries: SlotEntry[] = useMemo(() => {
    if (!profile || !activeSlotDate || !selectedDuration) return [];
    if (profile.anytime) {
      // "Anytime" mode: 8 AM to 8 PM, past hours dropped for today.
      const nowMs = Date.now();
      const base = getLocalMidnightAsUTC(activeSlotDate, viewerTz);
      return Array.from({ length: 13 }, (_, i) => 8 + i)
        .filter(h => base + h * 3600_000 > nowMs)
        .map(h => ({ time: `${String(h).padStart(2, '0')}:00`, taken: false }));
    }
    return generateSlotsWithTaken(profile, activeSlotDate, selectedDuration, existingBookings, creatorTz, viewerTz);
  }, [profile, activeSlotDate, selectedDuration, existingBookings, creatorTz, viewerTz]);

  const availableSlots = useMemo(() => slotEntries.filter(e => !e.taken).map(e => e.time), [slotEntries]);

  const priceForDuration = (minutes: number): number | null => {
    if (!profile) return null;
    const map: Record<number, number | null | undefined> = {
      5: profile.price5min,
      15: profile.price10min,
      30: profile.price30min,
      60: profile.price60min,
    };
    // 0 means the creator doesn't offer this length (the Book tab's "from" price skips it too).
    const p = map[minutes];
    return p != null && p > 0 ? p : null;
  };

  const maxBookingDate = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() + 7);
    d.setHours(23, 59, 59, 999);
    return d;
  }, [today]);

  const todayMidnight = useMemo(
    () => new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    [today],
  );

  const isDateAvailable = useCallback((year: number, month: number, day: number): boolean => {
    const d = new Date(year, month, day);
    if (d < todayMidnight) return false;
    if (d > maxBookingDate) return false;
    if (!profile) return true;
    if (profile.anytime) return true;
    const schedule = (profile.weeklySchedule ?? {}) as Record<string, unknown[]>;
    for (let shift = -1; shift <= 1; shift++) {
      const probeMs = getLocalMidnightAsUTC(d, viewerTz) + shift * 24 * 3600_000 + 12 * 3600_000;
      const key = getWeekdayInTimezone(new Date(probeMs), creatorTz);
      if ((schedule[key]?.length ?? 0) > 0) return true;
    }
    return false;
  }, [profile, todayMidnight, maxBookingDate, creatorTz, viewerTz]);

  // First priced length and first open day when the profile loads.
  useEffect(() => {
    if (!profile || autoSelectedRef.current) return;
    autoSelectedRef.current = true;
    const priceMap: Record<number, number | null | undefined> = {
      5: profile.price5min, 15: profile.price10min, 30: profile.price30min, 60: profile.price60min,
    };
    const firstOpt = DURATION_OPTIONS.find(o => (priceMap[o.minutes] ?? 0) > 0);
    if (firstOpt) setSelectedDuration(firstOpt.minutes);
    const base = new Date();
    for (let i = 0; i <= 7; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
      if (isDateAvailable(d.getFullYear(), d.getMonth(), d.getDate())) {
        setCalendarYear(d.getFullYear());
        setCalendarMonth(d.getMonth());
        setSelectedDay(d.getDate());
        break;
      }
    }
  }, [profile, isDateAvailable]);

  // Keep the chosen time honest; pre-pick the soonest free one.
  useEffect(() => {
    if (slotsLoading) return;
    if (selectedTime && !availableSlots.includes(selectedTime)) {
      setSelectedTime(null);
      return;
    }
    if (!selectedTime && availableSlots.length > 0) setSelectedTime(availableSlots[0]);
  }, [availableSlots, selectedTime, slotsLoading]);

  // A day with nothing bookable: walk forward until the user picks a date.
  useEffect(() => {
    if (!profile || !selectedDuration || slotsLoading) return;
    if (userPickedDateRef.current || selectedDay == null) return;
    if (availableSlots.length > 0) return;
    if (autoAdvanceCountRef.current >= 14) return;
    const current = new Date(calendarYear, calendarMonth, selectedDay);
    for (let i = 1; i <= 14; i++) {
      const d = new Date(current.getFullYear(), current.getMonth(), current.getDate() + i);
      if (d > maxBookingDate) break;
      if (isDateAvailable(d.getFullYear(), d.getMonth(), d.getDate())) {
        autoAdvanceCountRef.current += 1;
        setCalendarYear(d.getFullYear());
        setCalendarMonth(d.getMonth());
        setSelectedDay(d.getDate());
        return;
      }
    }
    autoAdvanceCountRef.current = 14;
  }, [availableSlots.length, calendarMonth, calendarYear, isDateAvailable, maxBookingDate, profile, selectedDay, selectedDuration, slotsLoading]);

  const reload = () => {
    setLoading(true);
    setLoadError(null);
    fetchAvailableSlots(targetUserId, isoDate(today))
      .then(data => {
        if (data?.profile) { setProfile(data.profile); setLoadError(null); }
        else setLoadError(`${targetName} hasn't set up their availability yet.`);
        if (data?.existingBookings) setExistingBookings(data.existingBookings);
      })
      .catch(() => setLoadError('Could not load booking details. Please try again.'))
      .finally(() => setLoading(false));
  };

  /** The user chose a day (strip or calendar): stop auto-advancing. */
  const pickDate = (y: number, m: number, d: number, time: string | null = null) => {
    userPickedDateRef.current = true;
    setPickedManually(true);
    setCalendarYear(y);
    setCalendarMonth(m);
    setSelectedDay(d);
    setSelectedTime(time);
  };
  const pickTime = (t: string) => { setSelectedTime(t); setPickedManually(true); };
  const pickDuration = (minutes: number) => { setSelectedDuration(minutes); setSelectedTime(null); };

  const scheduledAt = useMemo(() => {
    if (!selectedDate || !selectedTime) return null;
    const d = new Date(selectedDate);
    const [h, m] = selectedTime.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  }, [selectedDate, selectedTime]);

  return {
    profile, loading, loadError, slotsLoading, reload,
    viewerTz, creatorTz,
    selectedDuration, selectedDate, selectedDay, calendarMonth, calendarYear, selectedTime, scheduledAt,
    slotEntries, availableSlots, priceForDuration, isDateAvailable, maxBookingDate, todayMidnight,
    pickedManually, pickDate, pickTime, pickDuration, setSheetPickedDate,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchBookingsPage, type CallBooking } from '../../../services/premiumCallService';
import { BOOKINGS_PAGE, cursorOf, mayHaveMore, mergeBookings, stillInFuture } from './bookingPages';

/** One side of My bookings, loaded a page at a time. */
export function useBookingPages(role: 'caller' | 'callee', token: string | null | undefined) {
  const [items, setItems] = useState<CallBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [more, setMore] = useState(false);
  const itemsRef = useRef<CallBooking[]>([]);
  itemsRef.current = items;
  const busy = useRef(false);
  const started = useRef(false);

  /** First page again. Pages already loaded stay; fresh copies replace old ones. */
  const refresh = useCallback(async () => {
    if (!token) return;
    const page = await fetchBookingsPage(role, token, BOOKINGS_PAGE);
    setFailed(page == null);
    if (page) {
      setItems(cur => mergeBookings(cur, page));
      if (!started.current) setMore(mayHaveMore(page.length, page.length));
      started.current = true;
    }
    setLoading(false);
  }, [role, token]);

  const loadMore = useCallback(async () => {
    if (!token || busy.current) return;
    busy.current = true;
    setLoadingMore(true);
    setMoreFailed(false);
    const have = itemsRef.current;
    const page = await fetchBookingsPage(role, token, BOOKINGS_PAGE, cursorOf(have));
    if (page) {
      const known = new Set(have.map(b => b.id));
      setMore(mayHaveMore(page.length, page.filter(b => !known.has(b.id)).length));
      setItems(cur => mergeBookings(cur, page));
    } else setMoreFailed(true);
    setLoadingMore(false);
    busy.current = false;
  }, [role, token]);

  // Keep going until we have passed today, so the next call is never missing from Upcoming.
  useEffect(() => {
    if (more && !loadingMore && !moreFailed && stillInFuture(items)) void loadMore();
  }, [more, loadingMore, moreFailed, items, loadMore]);

  return { items, setItems, loading, setLoading, failed, loadingMore, moreFailed, more, refresh, loadMore };
}

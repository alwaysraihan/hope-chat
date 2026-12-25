import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAppSelector } from './redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { fetchMyFriendsOrThrow, type HopenityFriend } from '../services/friendsService';

const PAGE = 30;
/** Fewer rows than this may not fill the screen, and a list that does not scroll never asks for more. */
const ENOUGH = 12;

/**
 * My friends, a page at a time: the next page loads when the list reaches its end (`loadMore`). The server cannot search
 * friends by name, so while there is a search the remaining pages load one after the other.
 * Friends are the only people who can be added to a group directly (the server enforces it).
 */
export function useFriendContacts(opts: { search?: string; exclude?: (userId: string) => boolean } = {}) {
  const token = useAppSelector(selectAuthToken);
  const myId = String(useAppSelector(selectHopenityProfile)?.userId ?? '').trim();
  const [friends, setFriends] = useState<HopenityFriend[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const offset = useRef(0);
  const busy = useRef(false);
  /** Changes on reload, so the answer to an older request is dropped. */
  const run = useRef(0);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const mine = run.current;
    setLoading(true);
    setFailed(false);
    try {
      const page = await fetchMyFriendsOrThrow(myId, token, { limit: PAGE, offset: offset.current });
      if (mine !== run.current) return;
      const first = offset.current === 0;
      offset.current += page.friends.length;
      setHasMore(page.friends.length > 0 && (page.total == null ? page.friends.length >= PAGE : offset.current < page.total));
      setFriends(prev => {
        const all = first ? page.friends : [...prev, ...page.friends];
        const seen = new Set<string>();
        return all.filter(f => !seen.has(f.userId) && !!seen.add(f.userId));
      });
    } catch {
      if (mine === run.current) setFailed(true);
    } finally {
      if (mine === run.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, [myId, token]);

  const reload = useCallback(() => {
    run.current += 1;
    busy.current = false;
    offset.current = 0;
    setFriends([]);
    setHasMore(true);
    void load();
  }, [load]);

  useEffect(() => {
    reload();
    return () => { run.current += 1; };
  }, [reload]);

  const search = (opts.search ?? '').trim().toLowerCase();
  const { exclude } = opts;
  const shown = useMemo(
    () => friends.filter(f => !exclude?.(f.userId) && f.name.toLowerCase().includes(search)),
    [friends, exclude, search],
  );

  const more = hasMore && !loading && !failed;
  const loadMore = useCallback(() => { if (more) void load(); }, [more, load]);
  const needMore = search.length > 0 || shown.length < ENOUGH;
  useEffect(() => { if (needMore && friends.length > 0) loadMore(); }, [needMore, friends.length, loadMore]);

  /** `retry` asks again for the page that failed and keeps what is already there. */
  return { friends, shown, loading, failed, hasMore, loadMore, reload, retry: load };
}

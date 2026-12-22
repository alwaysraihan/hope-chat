import { useCallback, useEffect, useState } from 'react';

import { useAppSelector } from './redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { fetchMyFriendsOrThrow, type HopenityFriend } from '../services/friendsService';

/** Friends are the only people who can be added to a group directly (the server enforces it). */
export function useFriendContacts() {
  const token = useAppSelector(selectAuthToken);
  const myId = String(useAppSelector(selectHopenityProfile)?.userId ?? '').trim();
  const [friends, setFriends] = useState<HopenityFriend[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const page = await fetchMyFriendsOrThrow(myId, token, { limit: 500, offset: 0 });
      setFriends(page.friends);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [myId, token]);

  useEffect(() => {
    void load();
  }, [load]);

  return { friends, loading, failed, reload: load };
}

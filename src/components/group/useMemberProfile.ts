import { useEffect, useState } from 'react';
import { useAppSelector } from '../../hooks/redux';
import { selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { mapChatItemToSummary } from '../../context/ChatsContext';
import { fetchHopenityChatDirectory } from '../../services/chatService';
import { API_BASE_URL } from '../../config/env';
import { normalizeChatUserId } from '../../utils/chatUserId';
import { usernameFor } from '../../utils/peerProfile';

/**
 * Extra facts for the member sheet. The group payload has no username, so it is
 * looked up through people search; `blocked` is undefined until known.
 */
export function useMemberProfile(userId: string | undefined, name: string | undefined, token: string | null) {
  const profile = useAppSelector(selectHopenityProfile);
  const myId = normalizeChatUserId(profile?.userId) || 'me';
  const [found, setFound] = useState<{ userId?: string; username?: string; blocked?: boolean }>({});

  useEffect(() => {
    if (!userId || !token) return;
    let cancelled = false;
    const merge = (patch: { username?: string; blocked?: boolean }) => {
      if (!cancelled) setFound(prev => ({ ...(prev.userId === userId ? prev : {}), userId, ...patch }));
    };
    fetchHopenityChatDirectory(token, { status: 'blocked', limit: 100 })
      .then(dir => {
        const me = { _id: myId, name: 'You' };
        const peer = normalizeChatUserId(userId);
        merge({ blocked: dir.chats.some(c => normalizeChatUserId(mapChatItemToSummary(c, me).peerUserId) === peer) });
      })
      .catch(() => merge({ blocked: false }));
    if (name) {
      const query = new URLSearchParams({ limit: '30', searchTerm: name.trim() });
      fetch(`${API_BASE_URL}/api/v1/search/users?${query.toString()}`, { headers: { Authorization: `Bearer ${token}` } })
        .then(res => (res.ok ? res.json() : null))
        .then(json => {
          const username = usernameFor(userId, json?.responseObject?.results ?? json?.data?.users?.results ?? json?.results);
          if (username) merge({ username });
        })
        .catch(() => {});
    }
    return () => { cancelled = true; };
  }, [userId, name, token, myId]);

  return found.userId === userId ? found : {};
}

import { useEffect, useState } from 'react';
import { useAppSelector } from '../../../hooks/redux';
import { selectAuthToken } from '../../../redux/features/auth/authSlice';
import { useChats } from '../../../context/ChatsContext';
import { getOrCreatePeerChatWithInfo } from '../../../services/chatService';
import { fetchMyBookings, type CallBooking } from '../../../services/premiumCallService';

/** Loads one of my (caller) bookings by id; falls back to the latest one. */
export function useBooking(bookingId?: string | number) {
  const token = useAppSelector(selectAuthToken);
  const [booking, setBooking] = useState<CallBooking | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let live = true;
    fetchMyBookings('caller', token).then(list => {
      if (!live) return;
      const found =
        bookingId != null
          ? list.find(b => String(b.id) === String(bookingId))
          : [...list].sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime())[0];
      setBooking(found ?? null);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [token, bookingId]);
  return { booking, loading, token, setBooking };
}

export type PeerInfo = { name: string; avatarUrl: string | null };

/** Name + avatar of the other person: cached chat first, then a one-time lookup. */
export function usePeerInfo(peerId?: string | null): PeerInfo | null {
  const token = useAppSelector(selectAuthToken);
  const { conversations } = useChats();
  const [fetched, setFetched] = useState<PeerInfo | null>(null);
  const cached = peerId ? conversations.find(cv => cv.peerUserId === peerId) : undefined;
  useEffect(() => {
    if (!peerId || !token || cached) return;
    let live = true;
    getOrCreatePeerChatWithInfo(peerId, token).then(info => {
      if (live && info) setFetched({ name: info.peerName, avatarUrl: info.peerAvatarUrl });
    });
    return () => {
      live = false;
    };
  }, [peerId, token, cached]);
  if (cached) return { name: cached.name, avatarUrl: cached.avatarUrl ?? null };
  return fetched;
}

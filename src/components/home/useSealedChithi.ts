import { useCallback, useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { fetchChirkutInbox, fetchChirkutSettings, type Chirkut } from '../../services/chirkutService';
import { CHITHI_CHANGED_EVENT } from '../../services/chithiEvents';
import { setChirkutUnread } from '../../services/chirkutBadge';

/**
 * Unread (still sealed) Chithi letters for the chat list, from the same
 * GET /api/v1/chirkut/inbox the Chithi screen uses. Refreshes when the list
 * gains focus and when the letter screen reports a change.
 */
export function useSealedChithi(token: string | null | undefined, pageId: string | number | null) {
  const [letters, setLetters] = useState<Chirkut[]>([]);
  const [link, setLink] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!token) {
      setLetters([]);
      return;
    }
    try {
      const res = await fetchChirkutInbox(token, { pageId, limit: 20 });
      if (!alive.current) return;
      setLetters(res.items.filter(n => !n.read));
      setChirkutUnread(res.unread);
    } catch {
      /* keep what is on screen */
    }
  }, [token, pageId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    if (!token) return;
    fetchChirkutSettings(token, pageId)
      .then(s => alive.current && setLink(s.enabled && s.link ? s.link.replace(/\/chirkut(?=\/)/i, '/chithi') : null))
      .catch(() => undefined);
  }, [token, pageId]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      CHITHI_CHANGED_EVENT,
      (e: { id: number; removed?: boolean; opened?: boolean }) => {
        if (e?.removed || e?.opened) setLetters(prev => prev.filter(n => n.id !== e.id));
      },
    );
    return () => sub.remove();
  }, []);

  return { letters, link, reload: load };
}

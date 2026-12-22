import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChats } from '../../context/ChatsContext';
import { useAppSelector } from '../../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { normalizeChatUserId } from '../../utils/chatUserId';
import { fetchHistoryPage, type HistoryContext, type HistoryItem } from './history';

/** What history reading needs to know about a chat. `fallbackUseV2` covers chats not in the loaded list. */
export function useHistoryContext(chatId: string | undefined, fallbackUseV2 = true): HistoryContext | null {
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const myId = useAppSelector(s => s.auth.giftedChatUser?._id);
  const { conversations } = useChats();
  const conv = conversations.find(c => String(c.id) === String(chatId));
  const me = normalizeChatUserId(myId) || normalizeChatUserId(profile?.userId) || '';
  const isGroup = !!conv?.isGroup;
  const useV2 = conv ? isGroup || !conv.isV1Chat : fallbackUseV2;
  const peerUserId = conv?.peerUserId ?? null;
  const peerName = conv?.name;
  const names = conv?.groupMemberNames;
  return useMemo(
    () =>
      chatId && token
        ? {
            chatId,
            token,
            useV2,
            isGroup,
            me,
            peerUserId,
            myName: 'You',
            names: isGroup ? names : peerUserId && peerName ? { [peerUserId]: peerName } : undefined,
          }
        : null,
    [chatId, token, useV2, isGroup, me, peerUserId, peerName, names],
  );
}

export type HistoryState = {
  items: HistoryItem[];
  status: 'loading' | 'ready' | 'failed';
  /** There is older history not read yet. */
  hasMore: boolean;
  /** Messages read so far. */
  scanned: number;
  loadMore: () => void;
  retry: () => void;
};

/**
 * Pages back through a chat. Each load reads up to `maxPages` and stops early once `wanted`
 * new items have been found (0 = always read all of them).
 */
export function useChatHistory(
  ctx: HistoryContext | null,
  keep: (item: HistoryItem) => boolean,
  { maxPages = 5, wanted = 24 }: { maxPages?: number; wanted?: number } = {},
): HistoryState {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [status, setStatus] = useState<HistoryState['status']>('loading');
  const [hasMore, setHasMore] = useState(false);
  const [scanned, setScanned] = useState(0);
  const cursor = useRef<number | string | undefined>(undefined);
  const done = useRef(false);
  const busy = useRef(false);
  const alive = useRef(true);
  const keepRef = useRef(keep);
  keepRef.current = keep;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const load = useCallback(async () => {
    const c = ctxRef.current;
    if (!c) {
      setStatus('ready');
      return;
    }
    if (busy.current || done.current) return;
    busy.current = true;
    setStatus('loading');
    try {
      let found = 0;
      for (let page = 0; page < maxPages && !done.current && alive.current; page++) {
        const res = await fetchHistoryPage(c, cursor.current);
        if (!alive.current) return;
        const fresh = res.items.filter(i => keepRef.current(i));
        found += fresh.length;
        done.current = res.nextBefore == null;
        cursor.current = res.nextBefore ?? cursor.current;
        setItems(prev => {
          const seen = new Set(prev.map(i => i.id));
          return [...prev, ...fresh.filter(i => !seen.has(i.id))].sort((a, b) => b.at - a.at);
        });
        setScanned(n => n + res.scanned);
        setHasMore(!done.current);
        if (wanted > 0 && found >= wanted) break;
        // Let the screen breathe between pages of decryption.
        await new Promise<void>(r => setTimeout(r, 0));
      }
      if (alive.current) setStatus('ready');
    } catch {
      if (alive.current) setStatus('failed');
    } finally {
      busy.current = false;
    }
  }, [maxPages, wanted]);

  const key = ctx?.chatId;
  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [key, load]);

  return { items, status, hasMore, scanned, loadMore: () => void load(), retry: () => void load() };
}

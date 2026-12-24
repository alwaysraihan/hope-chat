import { useCallback, useMemo } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { useChats, type ConversationSummary } from '../../context/ChatsContext';
import { useAppSelector } from '../../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { patchConversationArchive, patchConversationMute, patchConversationPin } from '../../services/userSettingsService';
import { deleteConversationForMe, markHopenityChatRead } from '../../services/chatService';
import { leaveGroup } from '../../services/groupService';
import { setMutedConversation, setPinnedConversation } from '../../services/chatPrefs';
import {
  addArchivedConversation, addHiddenConversation, clearThreadMessagesCache, removeArchivedConversation, removeHiddenConversation, writeChatDirectoryCache,
} from '../../services/offlineCache';
import { CHAT_READ_LOCALLY_EVENT } from '../../services/openChat';

export type ChatRef = { id: string; isGroup?: boolean; isV1Chat?: boolean };

/**
 * What can be done to one chat, for chat info and the chat list's long-press sheet. Each shows its
 * result at once, resolves true when the server agreed, and puts everything back when it did not.
 */
export function useChatActions() {
  const token = useAppSelector(selectAuthToken);
  const userId = String(useAppSelector(selectHopenityProfile)?.userId ?? '');
  const { conversations, setConversations } = useChats();

  const patch = useCallback((id: string, change: Partial<ConversationSummary>) =>
    setConversations(prev => prev.map(c => (c.id === id ? { ...c, ...change } : c))), [setConversations]);

  /** Takes the row out of the list for good. Returns the way back. */
  const takeOut = useCallback((id: string): (() => void) => {
    const row = conversations.find(c => c.id === id);
    const save = (next: ConversationSummary[]) => {
      if (userId && userId !== 'me') writeChatDirectoryCache(userId, next);
      return next;
    };
    // Persisted, so neither the cache nor a reload brings it back; a new message does.
    addHiddenConversation(id, row?.sortAt ?? null);
    setConversations(prev => save(prev.filter(c => c.id !== id)));
    return () => {
      removeHiddenConversation(id);
      if (row) setConversations(prev => (prev.some(c => c.id === id) ? prev : save([row, ...prev].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.sortAt ?? 0) - (a.sortAt ?? 0)))));
    };
  }, [conversations, setConversations, userId]);

  return useMemo(() => {
    const ok = (p: Promise<boolean>) => p.catch(() => false);
    return {
      pin: async (chat: ChatRef, on: boolean): Promise<boolean> => {
        const show = (v: boolean) => {
          setPinnedConversation(chat.id, v);
          setConversations(prev => {
            const next = prev.map(c => (c.id === chat.id ? { ...c, pinned: v } : c));
            return [...next.filter(c => c.pinned), ...next.filter(c => !c.pinned)];
          });
        };
        show(on);
        const done = !!token && (await ok(patchConversationPin(chat.id, on, token)));
        if (!done) show(!on);
        return done;
      },
      mute: async (chat: ChatRef, on: boolean): Promise<boolean> => {
        const show = (v: boolean) => {
          setMutedConversation(chat.id, v);
          patch(chat.id, { isMuted: v });
        };
        show(on);
        const done = !!token && (await ok(patchConversationMute(chat.id, on, token, !!chat.isGroup || !chat.isV1Chat)));
        if (!done) show(!on);
        return done;
      },
      markRead: async (chat: ChatRef): Promise<boolean> => {
        const done = await ok(markHopenityChatRead(chat.id, token, !!chat.isGroup, !chat.isGroup && !chat.isV1Chat));
        if (done) DeviceEventEmitter.emit(CHAT_READ_LOCALLY_EVENT, chat.id);
        return done;
      },
      archive: async (chat: ChatRef): Promise<boolean> => {
        if (!token) return false;
        // Kept as it is, so the Archive screen can show it without asking the server.
        const row = conversations.find(c => c.id === chat.id);
        if (row) addArchivedConversation(row);
        const putBack = takeOut(chat.id);
        const done = await ok(patchConversationArchive(chat.id, true, token));
        if (!done) {
          removeArchivedConversation(chat.id);
          putBack();
        }
        return done;
      },
      /** Only this person's copy. */
      remove: async (chat: ChatRef): Promise<boolean> => {
        if (!token) return false;
        const putBack = takeOut(chat.id);
        const done = await deleteConversationForMe(chat.id, token, !!chat.isGroup || !chat.isV1Chat);
        if (done) clearThreadMessagesCache(chat.id);
        else putBack();
        return done;
      },
      leave: async (chat: ChatRef): Promise<boolean> => {
        const done = !!token && (await ok(leaveGroup(chat.id, token)));
        if (done) takeOut(chat.id);
        return done;
      },
    };
  }, [token, conversations, setConversations, patch, takeOut]);
}

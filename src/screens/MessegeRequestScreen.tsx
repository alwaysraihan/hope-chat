import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mail } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { RootStackNavigatorParamList } from '../types/navigators';
import { useT } from '../hooks/useT';
import {
  acceptHopenityChatRequest,
  fetchChatRequests,
  formatChatTime,
  HopenityChatItem,
} from '../services/chatService';
import { readRequestsCache, writeRequestsCache } from '../services/offlineCache';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import {
  clearAuth,
  selectActivePage,
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import { mapChatItemToSummary, useChats } from '../context/ChatsContext';
import type { ConversationSummary } from '../context/ChatsContext';
import { normalizeChatUserId } from '../utils/chatUserId';
import { resolveLiveKitRoomName } from '../utils/livekitRoomId';
import { useAppTheme, useColors } from '../context/ThemeContext';
import { Avatar, Button, EmptyState, NavHeader, Pill, SectionLabel } from '../ui';
import { RequestActions, confirmDeleteRequest } from '../components/message/RequestCard';
import { isRequestDeleted } from '../services/v2/deletedRequests';
import { Toast } from '../components/Toast';
import { callSocket } from '../services/callSocket';
import { GroupInviteCard } from '../components/group/GroupInviteCard';
import { refreshGroupInvites, useGroupInvites } from '../services/v2/groupInvites';
import {
  REQUEST_CHANGED_EVENT,
  requestKey,
  revertAccepted,
  singleFlight,
  upsertAccepted,
  type RequestChange,
} from '../services/messageRequests';

type Props = NativeStackScreenProps<
  RootStackNavigatorParamList,
  'MessageRequests'
>;

function isIncoming(chat: HopenityChatItem, localUserId: string): boolean {
  if (!chat.requestedById) return true;
  const rid =
    normalizeChatUserId(String(chat.requestedById).trim()) ||
    String(chat.requestedById).trim();
  const lid = normalizeChatUserId(localUserId) || localUserId;
  return rid !== lid;
}

type RequestRowData = {
  summary: ConversationSummary;
  incoming: boolean;
  /** v1 rows carry a conversationKey; v2-merged rows are tagged `_source: "v2"`. */
  preferV2: boolean;
  previewText: string;
  secondaryTime: string;
};

type RequestRowProps = {
  row: RequestRowData;
  onAccept: (row: RequestRowData) => void;
  onDelete: (row: RequestRowData) => void;
  onBlock: (row: RequestRowData) => void;
  onOpen: (row: RequestRowData) => void;
};

/** Memoized card: the screen re-renders on every requests refetch. */
const RequestRow = React.memo(function RequestRow({ row, onAccept, onDelete, onBlock, onOpen }: RequestRowProps) {
  const c = useColors();
  const { summary, incoming, previewText, secondaryTime } = row;
  return (
    <View style={{ marginHorizontal: 14, marginBottom: 10, borderRadius: 20, backgroundColor: c.cardBg, padding: 14 }}>
      <Pressable
        onPress={() => onOpen(row)}
        accessibilityRole="button"
        accessibilityLabel={incoming ? `${summary.name}, message request, ${secondaryTime}. Open to read it.` : `${summary.name}, request you sent, waiting`}
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar uri={summary.avatarUrl} name={summary.name} size={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '700' }} numberOfLines={1}>{summary.name}</Text>
            <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 1 }} numberOfLines={1}>
              {`${incoming ? 'Wants to chat' : 'You sent a request'}${secondaryTime ? ` · ${secondaryTime}` : ''}`}
            </Text>
          </View>
          {incoming ? null : <Pill label="Waiting" />}
        </View>
        <View style={{ marginTop: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: c.background }}>
          <Text numberOfLines={3} style={{ fontSize: 14.5, lineHeight: 20, color: incoming ? c.textPrimary : c.textSecondary }}>{previewText}</Text>
        </View>
      </Pressable>
      {incoming ? (
        <View style={{ marginTop: 12 }}>
          <RequestActions onAccept={() => onAccept(row)} onDelete={() => onDelete(row)} onBlock={() => onBlock(row)} />
        </View>
      ) : null}
    </View>
  );
});

const MessageRequestsScreen: React.FC<Props> = ({ navigation }) => {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const t = useT();
  const dispatch = useAppDispatch();
  const token = useAppSelector(selectAuthToken);
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);
  const profile = useAppSelector(selectHopenityProfile);
  const activePage = useAppSelector(selectActivePage);
  const localUser = useMemo(
    () => ({
      _id:
        normalizeChatUserId(giftedChatUser?._id) ||
        normalizeChatUserId(profile?.userId) ||
        'me',
      name: giftedChatUser?.name ?? profile?.displayName ?? 'You',
    }),
    [giftedChatUser, profile],
  );

  const { reloadConversations, markRequestsSeen, setConversations, adjustRequestCount } = useChats();

  // Opening the folder clears the badge — the user has now seen these.
  useEffect(() => {
    markRequestsSeen();
  }, [markRequestsSeen]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [requested, setRequested] = useState<HopenityChatItem[]>(() => {
    const cached = readRequestsCache(
      normalizeChatUserId(giftedChatUser?._id) ||
      normalizeChatUserId(profile?.userId) ||
      'me',
    );
    return (cached as HopenityChatItem[] | null) ?? [];
  });
  /** Rows being accepted: hidden even if a refetch still returns them. */
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadRequested = useCallback(async (silent = false) => {
    if (!token) {
      setRequested([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const pageId = activePage?.id ? Number(activePage.id) : undefined;
      const { chats, httpStatus, hasMore: more, nextOffset: nOffset } =
        await fetchChatRequests(token, pageId, 0, 100);
      if (httpStatus === 401) {
        dispatch(clearAuth());
        setRequested([]);
        return;
      }
      if (httpStatus < 200 || httpStatus >= 300) {
        setLoadFailed(true);
        return;
      }
      setLoadFailed(false);
      setRequested(chats);
      setHasMore(more);
      setNextOffset(nOffset);
      writeRequestsCache(localUser._id, chats);
    } catch (e) {
      console.warn('[MessageRequestsScreen] load requested:', e);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [dispatch, token, localUser._id, activePage?.id]);

  // Requests screen used to silently show only the first 100 pending requests —
  // the backend hard-capped there with no way to page further. It now supports
  // offset/limit, so keep fetching further pages as the user scrolls.
  const loadMoreRequested = useCallback(async () => {
    if (!token || !hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const pageId = activePage?.id ? Number(activePage.id) : undefined;
      const { chats, httpStatus, hasMore: more, nextOffset: nOffset } =
        await fetchChatRequests(token, pageId, nextOffset, 100);
      if (httpStatus === 401) {
        dispatch(clearAuth());
        return;
      }
      setRequested(prev => {
        const seen = new Set(prev.map(c => String(c.id)));
        const merged = [...prev, ...chats.filter(c => !seen.has(String(c.id)))];
        writeRequestsCache(localUser._id, merged);
        return merged;
      });
      setHasMore(more);
      setNextOffset(nOffset);
    } catch (e) {
      console.error('[MessageRequestsScreen] load more requested:', e);
    } finally {
      setLoadingMore(false);
    }
  }, [token, hasMore, loadingMore, activePage?.id, nextOffset, dispatch, localUser._id]);

  // Re-read on every focus: a request opened from here may have been accepted,
  // deleted or blocked in the thread.
  const hasRowsRef = useRef(requested.length > 0);
  hasRowsRef.current = requested.length > 0;
  useFocusEffect(
    useCallback(() => {
      void loadRequested(hasRowsRef.current);
      void refreshGroupInvites();
      return undefined;
    }, [loadRequested]),
  );

  // Live while open: new message, unsend or edit, and accept or removal from another device.
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const refresh = () => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          void loadRequested(true);
        }, 400);
      };
      const offs = [
        callSocket.onNewMessage(refresh),
        callSocket.onMessageDeleted(refresh),
        callSocket.onMessageEdited(refresh),
      ];
      const sub = DeviceEventEmitter.addListener(REQUEST_CHANGED_EVENT, (change: RequestChange) => {
        setRequested(prev =>
          prev.filter(x => String(x.id) !== change.chatId || (change.v1 !== undefined && change.v1 !== !!(x as { conversationKey?: unknown }).conversationKey)),
        );
        refresh();
      });
      return () => {
        if (timer) clearTimeout(timer);
        offs.forEach(off => off());
        sub.remove();
      };
    }, [loadRequested]),
  );

  const rows = useMemo<RequestRowData[]>(() => {
    const isV2 = (chat: HopenityChatItem) =>
      (chat as { _source?: string })._source === 'v2' || (chat as { conversationKey?: unknown }).conversationKey == null;
    const visible = requested.filter(
      chat => !isRequestDeleted(String(chat.id), isV2(chat), chat.messages?.[0]?.createdAt ?? chat.messages?.[0]?.created_at),
    );
    return visible.filter(chat => !hidden.has(requestKey(String(chat.id), isV2(chat)))).map(chat => {
      const summary = mapChatItemToSummary(chat, localUser);
      const incoming = isIncoming(chat, localUser._id);
      const lastTs = chat.messages?.[0]?.createdAt ?? chat.messages?.[0]?.created_at;
      // Trimmed: a whitespace-only preview drew an empty grey box.
      const previewText =
        String(summary.preview ?? '').trim() ||
        String(chat.messages?.[0]?.content ?? '').trim() ||
        (incoming ? 'Sent you a message request' : 'Your request is pending');
      return {
        summary,
        incoming,
        preferV2: isV2(chat),
        previewText,
        secondaryTime: formatChatTime(lastTs),
      };
    });
  }, [requested, localUser, hidden]);

  // The row leaves at once; it comes back only if the server says no.
  const onAccept = useCallback(
    async (row: RequestRowData) => {
      if (!token) return;
      const { id } = row.summary;
      const key = requestKey(id, row.preferV2);
      const chat = { ...row.summary, isV1Chat: !row.preferV2 };
      const hide = (on: boolean) =>
        setHidden(prev => {
          const next = new Set(prev);
          if (on) next.add(key);
          else next.delete(key);
          return next;
        });
      hide(true);
      setConversations(prev => upsertAccepted(prev, chat));
      adjustRequestCount(-1);
      const { ok, gone } = await singleFlight(key, () =>
        acceptHopenityChatRequest(id, token, { preferV2: row.preferV2 }),
      );
      if (ok) {
        Toast.success(`You can chat with ${row.summary.name} now`);
      } else {
        setConversations(prev => revertAccepted(prev, chat));
        if (!gone) adjustRequestCount(1);
        Toast.error(gone ? t.request_gone : t.request_accept_failed);
      }
      await Promise.all([loadRequested(true), reloadConversations()]);
      hide(false);
    },
    [token, loadRequested, reloadConversations, setConversations, adjustRequestCount, t],
  );

  const onOpen = useCallback(
    (row: RequestRowData) => {
      navigation.navigate('Inbox', {
        conversationId: row.summary.id,
        displayName: row.summary.name,
        avatarUrl: row.summary.avatarUrl,
        liveKitRoom: resolveLiveKitRoomName({
          conversationId: row.summary.id,
          peerUserId: row.summary.peerUserId,
          localUserId: localUser._id,
          isGroup: row.summary.isGroup,
        }),
        seedConversation: { ...row.summary, messages: [] },
      });
    },
    [navigation, localUser._id],
  );

  const onDelete = useCallback(
    (row: RequestRowData) =>
      confirmDeleteRequest({
        chatId: row.summary.id,
        name: row.summary.name,
        v2: row.preferV2,
        token,
        onDeleted: () => {
          setRequested(prev => {
            const next = prev.filter(x => String(x.id) !== row.summary.id);
            writeRequestsCache(localUser._id, next);
            return next;
          });
          void reloadConversations();
        },
      }),
    [token, localUser._id, reloadConversations],
  );

  const onBlock = useCallback(
    (row: RequestRowData) =>
      navigation.navigate('BlockedUser', { chatId: row.summary.id, peerName: row.summary.name, isBlocked: false, useV2: row.preferV2, isRequest: true }),
    [navigation],
  );

  const renderItem = useCallback(
    ({ item }: { item: RequestRowData }) => (
      <RequestRow row={item} onAccept={onAccept} onDelete={onDelete} onBlock={onBlock} onOpen={onOpen} />
    ),
    [onAccept, onDelete, onBlock, onOpen],
  );

  // Groups invite the person, not one of their pages.
  const allInvites = useGroupInvites();
  const invites = activePage ? [] : allInvites;
  const onJoined = useCallback(() => { void reloadConversations(); }, [reloadConversations]);

  const keyExtractor = useCallback((item: RequestRowData) => item.summary.id, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <NavHeader title={t.message_requests} onBack={() => navigation.goBack()} />
      <FlatList
        data={rows}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={{ paddingBottom: insets.bottom + 24, flexGrow: 1 }}
        ListHeaderComponent={
          rows.length || invites.length ? (
            <View>
              {invites.length ? <SectionLabel>Group Invites</SectionLabel> : null}
              {invites.map(i => <GroupInviteCard key={i.groupId} invite={i} onJoined={onJoined} />)}
              {rows.length ? (
                <>
                  {invites.length ? <SectionLabel>{t.message_requests}</SectionLabel> : null}
                  <Text style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12, fontSize: 13.5, lineHeight: 19, color: colors.textSecondary }}>{t.requests_info}</Text>
                </>
              ) : null}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          loading ? (
            <View style={{ paddingVertical: 48 }}><ActivityIndicator color={colors.primary} /></View>
          ) : loadFailed ? (
            <EmptyState title="Couldn’t load requests" body="Check your connection and try again." action={<Button variant="secondary" title="Try again" onPress={() => loadRequested()} />} />
          ) : invites.length ? undefined : (
            <EmptyState icon={<Mail size={34} color={colors.textSecondary} />} title={t.no_pending_requests} body="When someone new writes to you, it lands here instead of your chats." />
          )
        }
        onEndReached={loadMoreRequested}
        onEndReachedThreshold={0.4}
        ListFooterComponent={loadingMore ? <View style={{ paddingVertical: 12 }}><ActivityIndicator size="small" color={colors.primary} /></View> : undefined}
      />
    </View>
  );
};

export default MessageRequestsScreen;

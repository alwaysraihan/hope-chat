import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Users, Video } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Avatar, ErrorState, Group, NavHeader, Row, SearchField, SectionLabel } from '../ui';
import { useAppSelector } from '../hooks/redux';
import { selectActivePage, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { useChats } from '../context/ChatsContext';
import { API_BASE_URL } from '../config/env';
import { normalizeChatUserId } from '../utils/chatUserId';
import { resolveLiveKitRoomName } from '../utils/livekitRoomId';
import { openablePeerChatId } from '../utils/openPeerChat';
import { ordinaryChatWith } from '../services/bookingChat';
import { useFriendContacts } from '../hooks/useFriendContacts';

type Person = { userId: string; name: string; avatarUrl: string | null; sub?: string; online?: boolean };

async function searchUsers(term: string, token: string | null): Promise<Person[]> {
  const params = new URLSearchParams({ limit: '30', searchTerm: term.trim() });
  const res = await fetch(`${API_BASE_URL}/api/v1/search/users?${params.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`search ${res.status}`);
  const json = await res.json();
  const list = json?.responseObject?.results ?? json?.data?.users?.results ?? json?.results ?? [];
  return (Array.isArray(list) ? list : []).map((u: any) => ({
    userId: String(u.user_id),
    name: u.name,
    avatarUrl: u.image ?? null,
    sub: u.username ? `@${u.username}` : undefined,
    online: u.isOnline,
  }));
}

/** New message: New group row, suggested people, search across people. */
export default function NewChatScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const token = useAppSelector(s => s.auth.token);
  const activePage = useAppSelector(selectActivePage);
  const profile = useAppSelector(selectHopenityProfile);
  const giftedChatUser = useAppSelector(s => s.auth.giftedChatUser);
  const { conversations } = useChats();
  const localUserId = normalizeChatUserId(giftedChatUser?._id) || normalizeChatUserId(profile?.userId) || '';

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const { friends, loading: friendsLoading, failed: friendsFailed, loadMore, retry } = useFriendContacts();
  const [searchFailed, setSearchFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suggested = useMemo<Person[]>(() => {
    const recent: Person[] = conversations
      .filter(x => !x.isGroup && !x.needsAcceptance && !x.peerPageId && x.peerUserId)
      .filter((x, i, all) => all.findIndex(o => o.peerUserId === x.peerUserId) === i)
      .slice(0, 8)
      .map(x => ({ userId: String(x.peerUserId), name: x.name, avatarUrl: x.avatarUrl ?? null, sub: x.isOnline ? 'Active now' : undefined, online: x.isOnline }));
    const seen = new Set(recent.map(p => p.userId));
    const rest = friends.filter(f => !seen.has(f.userId)).map(f => ({ userId: f.userId, name: f.name, avatarUrl: f.avatarUrl, sub: f.username ? `@${f.username}` : 'Friend' }));
    return [...recent, ...rest];
  }, [conversations, friends]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setSearchFailed(false);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setLoading(true);
      setSearchFailed(false);
      searchUsers(query, token)
        .then(setResults)
        .catch(() => { setResults([]); setSearchFailed(true); })
        .finally(() => setLoading(false));
    }, 400);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query, token, attempt]);

  const open = useCallback(
    async (p: Person) => {
      const existing = ordinaryChatWith(conversations, p.userId);
      let conversationId: string;
      if (existing) conversationId = String(existing.id);
      else {
        const realId = await openablePeerChatId({ userId: p.userId, name: p.name, token, senderPageId: activePage?.id });
        if (!realId) return;
        conversationId = realId;
      }
      nav.replace('Inbox', {
        conversationId,
        displayName: p.name,
        avatarUrl: p.avatarUrl,
        liveKitRoom: resolveLiveKitRoomName({ conversationId, peerUserId: p.userId, localUserId }),
        seedConversation: existing ?? {
          id: conversationId,
          name: p.name,
          avatarUrl: p.avatarUrl,
          peerUserId: p.userId,
          isGroup: false,
          needsAcceptance: false,
          preview: '',
          time: '',
          unreadCount: 0,
          messages: [],
        },
      });
    },
    [conversations, token, nav, localUserId, activePage?.id],
  );

  const searching = query.trim().length > 0;
  const data = searching ? results : suggested;

  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      <NavHeader title="New Message" background={c.cardBg} onBack={() => nav.goBack()} />
      <View style={{ paddingTop: 8 }}>
        <SearchField placeholder="To: name or @username" value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" />
      </View>
      <FlatList<Person>
        data={data}
        keyExtractor={p => p.userId}
        keyboardShouldPersistTaps="handled"
        onEndReached={searching ? undefined : loadMore}
        onEndReachedThreshold={0.6}
        ListFooterComponent={
          searching ? undefined : friendsLoading ? (
            <ActivityIndicator style={{ marginVertical: 20 }} color={c.primary} />
          ) : friendsFailed && data.length > 0 ? (
            <Text accessibilityRole="button" onPress={() => void retry()} style={{ textAlign: 'center', color: c.textSecondary, paddingVertical: 20 }}>Couldn't load more friends. Tap to try again.</Text>
          ) : undefined
        }
        ListHeaderComponent={
          searching ? undefined : (
            <>
              <Group style={{ marginTop: 4 }}>
                <Row first title="New Group" icon={<Users size={18} color="#fff" />} iconBg="#0A84FF" onPress={() => nav.navigate('NewGroup')} />
                <Row title="Book a Call" subtitle="Doctors, creators and experts" icon={<Video size={18} color="#fff" />} iconBg="#7C5CFF" onPress={() => nav.popTo('BottomTab', { screen: 'Booking' })} />
              </Group>
              <SectionLabel>Suggested</SectionLabel>
            </>
          )
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => open(item)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: pressed ? c.surface : 'transparent' })}>
            <Avatar uri={item.avatarUrl} name={item.name} size={44} online={item.online} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15.5, fontWeight: '600', color: c.textPrimary }} numberOfLines={1}>{item.name}</Text>
              {item.sub ? <Text style={{ fontSize: 13, color: c.textSecondary }} numberOfLines={1}>{item.sub}</Text> : null}
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={{ marginTop: 24 }} color={c.primary} />
          ) : searching ? (
            searchFailed ? (
              <ErrorState onRetry={() => setAttempt(a => a + 1)} />
            ) : (
              <Text style={{ textAlign: 'center', color: c.textSecondary, marginTop: 32 }}>No results for "{query}"</Text>
            )
          ) : friendsFailed ? (
            <ErrorState onRetry={() => void retry()} />
          ) : undefined
        }
      />
    </View>
  );
}

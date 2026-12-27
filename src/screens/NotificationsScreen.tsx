import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  Animated,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BellOff, CalendarDays, Mail, Users } from 'lucide-react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { openInHopenity } from '../utils/openInHopenity';
import type {
  BottomTabNavigatorParamList,
  RootStackNavigatorParamList,
} from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import {
  readNotificationsCache,
  writeNotificationsCache,
} from '../services/offlineCache';
import { API_BASE_URL } from '../config/env';
import { useT } from '../hooks/useT';
import type { Translations } from '../i18n/translations';
import { respondToFriendRequest, type FriendRequestResult } from '../services/friendsService';
import { Toast } from '../components/Toast';
import { CallIcon, callVisual, parseMissedCallAlert } from '../components/call/callVisual';
import { AppColors, useAppTheme } from '../context/ThemeContext';
import { useChats } from '../context/ChatsContext';
import { fetchPerson } from '../services/person';
import { setPendingPeerLink } from '../services/peerDeepLink';
import { normalizeChatUserId } from '../utils/chatUserId';
import { Avatar, Button, ChipRow, ErrorState, LargeTitleHeader } from '../ui';
import { fetchMockAlerts, type MockAlert } from '../services/v2/alerts';
import { useTabBarSpace } from '../components/CustomTabBar';

type Props = CompositeScreenProps<
  BottomTabScreenProps<BottomTabNavigatorParamList, 'Notifications'>,
  NativeStackScreenProps<RootStackNavigatorParamList>
>;

// ─── Types ────────────────────────────────────────────────────────────────────

type NotifActor = {
  id?: number;
  user_id?: string;
  username?: string | null;
  name?: string;
  image?: string | null;
};

type NotifItem = {
  id: number;
  type: string;
  is_read: boolean;
  created_at: string;
  actor?: NotifActor;
  post_id?: number | null;
  actor_page_id?: number | null;
  post?: { id?: number; content?: string };
  comment?: { content?: string };
  friendship_status?: string;
  friendship_id?: number | null;
};

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonBox({
  width,
  height,
  borderRadius = 6,
  style,
}: {
  width: number | string;
  height: number;
  borderRadius?: number;
  style?: object;
}) {
  const { colors } = useAppTheme();
  const opacity = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: colors.backgroundDeep,
        },
        { opacity },
        style,
      ]}
    />
  );
}

function SkeletonRow() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 12 }}>
      <SkeletonBox width={52} height={52} borderRadius={26} />
      <View style={{ flex: 1, gap: 8 }}>
        <SkeletonBox width="70%" height={14} />
        <SkeletonBox width="40%" height={11} />
      </View>
    </View>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function relativeTime(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  return `${Math.floor(diff / 604800)}w`;
}

function notifMessage(n: NotifItem, t: Translations): string {
  const name = n.actor?.name ?? 'Someone';
  switch (n.type) {
    case 'POST_LIKE':
      return `${name} liked your post.`;
    case 'COMMENT':
      return `${name} commented on your post.`;
    case 'COMMENT_REPLY':
      return `${name} replied to your comment.`;
    case 'STORY_REACTION':
      return `${name} reacted to your story.`;
    case 'PAGE_FOLLOW':
      return `${name} followed your page.`;
    case 'FRIEND_REQUEST':
      return t.friend_sent_you.replace('{name}', name);
    case 'FRIEND_REQUEST_ACCEPTED':
      return t.friend_accepted_you.replace('{name}', name);
    case 'MESSAGE':
      return `${name} sent you a message.`;
    case 'BLOOD_REQUEST':
      return `${name} posted a blood request.`;
    case 'DONATION_REQUEST':
      return `${name} made a donation request.`;
    case 'DONATION_ACCEPTED':
      return `Your donation was accepted by ${name}.`;
    case 'DONATION_REJECTED':
      return `Your donation was declined by ${name}.`;
    case 'POST_UPLOAD_QUEUED':
      return 'Your post is being uploaded.';
    case 'POST_PUBLISHED':
      return 'Your post has been published.';
    case 'POST_BLOCKED':
      return 'Your post was removed for violating community guidelines.';
    case 'RECHARGE_APPROVED':
      return 'Your recharge request was approved.';
    case 'RECHARGE_DECLINED':
      return 'Your recharge request was declined.';
    case 'WITHDRAWAL_APPROVED':
      return 'Your withdrawal request was approved.';
    case 'WITHDRAWAL_REJECTED':
      return 'Your withdrawal request was rejected.';
    case 'VERIFICATION_APPROVED':
      return 'Your account has been verified.';
    case 'VERIFICATION_REJECTED':
      return 'Your verification request was rejected.';
    case 'DEVICE_APPROVAL_REQUEST':
      return 'A new device is requesting access to your account.';
    case 'AD_CAMPAIGN_ACTIVITY':
      return 'Your ad campaign has activity.';
    case 'AD_CAMPAIGN_COMPLETED':
      return 'Your ad campaign has completed.';
    case 'CONTEST_APPROVED':
      return 'Your contest entry was approved.';
    case 'CONTEST_REJECTED':
      return 'Your contest entry was rejected.';
    default:
      return `New notification from ${name}.`;
  }
}

function sectionLabel(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  return diff < 86400 ? 'Today' : 'Earlier';
}

/** Which filter chip a Hopenity notification type belongs to. */
function categoryOf(type: string): string {
  if (type === 'FRIEND_REQUEST' || type === 'DEVICE_APPROVAL_REQUEST' || type === 'DONATION_REQUEST') return 'requests';
  return 'other';
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'calls', label: 'Calls' },
  { key: 'bookings', label: 'Bookings' },
  { key: 'requests', label: 'Requests' },
];

/** `*bold*` markers to nested bold Text. */
function RichText({ text, style, bold }: { text: string; style: any; bold: any }) {
  return (
    <Text style={style} numberOfLines={2}>
      {text.split('*').map((seg, i) => (i % 2 ? <Text key={i} style={bold}>{seg}</Text> : seg))}
    </Text>
  );
}

/** Alerts you answer: a message in its chat here, a comment on its post in Hopenity. */
const REPLY = new Set(['MESSAGE', 'COMMENT', 'COMMENT_REPLY']);

const requestKey = (n: NotifItem) => `${n.actor?.user_id}:${n.friendship_id ?? ''}`;

// ─── API helpers ──────────────────────────────────────────────────────────────

async function apiFetch(url: string, token: string | null, init?: RequestInit) {
  return fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((init?.headers as object) ?? {}),
    },
  });
}

async function loadNotifications(token: string | null): Promise<NotifItem[]> {
  const res = await apiFetch(
    `${API_BASE_URL}/api/v1/notifications?page=1&limit=50`,
    token,
  );
  if (!res.ok) throw new Error(`notifications ${res.status}`);
  const json = await res.json();
  const list = json?.responseObject ?? json?.data ?? json?.notifications ?? [];
  return Array.isArray(list) ? list : [];
}

async function markRead(id: number, token: string | null): Promise<void> {
  await apiFetch(`${API_BASE_URL}/api/v1/notifications/${id}/read`, token, {
    method: 'PATCH',
    body: '{}',
  });
}

async function markAllRead(token: string | null): Promise<void> {
  await apiFetch(`${API_BASE_URL}/api/v1/notifications/read-all`, token, {
    method: 'PATCH',
    body: '{}',
  });
}

// ─── Screen ───────────────────────────────────────────────────────────────────

const NotificationsScreen: React.FC<Props> = ({ navigation }) => {
  const t = useT();
  const tabBarSpace = useTabBarSpace();
  const token = useAppSelector(s => s.auth.token);
  const userId = useAppSelector(selectHopenityProfile)?.userId ?? 'me';
  const { colors } = useAppTheme();
  const styles = useMemo(() => stylesFunc(colors), [colors]);

  const [items, setItems] = useState<NotifItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all');
  const [mocks, setMocks] = useState<MockAlert[]>([]);
  // Friend requests answered from this list, keyed by sender and request.
  const [answered, setAnswered] = useState<Record<string, FriendRequestResult>>({});
  const inFlight = useRef(new Set<string>());
  const { isDark } = useAppTheme();

  const respond = useCallback(
    async (item: NotifItem, action: 'accept' | 'reject') => {
      const actorUserId = item.actor?.user_id;
      if (!actorUserId) return;
      const key = requestKey(item);
      if (inFlight.current.has(key)) return;
      inFlight.current.add(key);
      // Shown at once; taken back if the server refuses.
      setAnswered(prev => ({ ...prev, [key]: action === 'accept' ? 'friends' : 'removed' }));
      try {
        const result = await respondToFriendRequest({ action, actorUserId, friendshipId: item.friendship_id, token });
        setAnswered(prev => ({ ...prev, [key]: result }));
        if (result === 'friends') {
          setItems(prev => {
            const next = prev.map(n => (n.type === 'FRIEND_REQUEST' && requestKey(n) === key ? { ...n, friendship_status: 'ACCEPTED' } : n));
            writeNotificationsCache(userId, next);
            return next;
          });
        }
      } catch {
        setAnswered(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        Toast.show(t.friend_failed, 'error');
      } finally {
        inFlight.current.delete(key);
      }
    },
    [token, userId, t],
  );
  // HopeChat alerts (missed calls, bookings): refetched every time the tab is
  // shown, since the tab stays mounted and a missed call can land any time.
  useFocusEffect(
    useCallback(() => {
      void fetchMockAlerts().then(setMocks);
    }, []),
  );

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      if (isRefresh) void fetchMockAlerts().then(setMocks);
      setLoadFailed(false);
      try {
        const data = await loadNotifications(token);
        setItems(data);
        writeNotificationsCache(userId, data);
      } catch {
        // Keep any items already on screen; with none, the screen shows an error (not the empty state).
        setLoadFailed(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, userId],
  );

  // Restore cached notifications instantly before the network response arrives
  const cacheLoaded = useRef(false);
  useEffect(() => {
    if (cacheLoaded.current || userId === 'me') return;
    cacheLoaded.current = true;
    const cached = readNotificationsCache(userId);
    if (cached && cached.length > 0) {
      setItems(cached as NotifItem[]);
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Auto-mark all unread notifications as read the moment the screen comes
  // into focus — no manual button needed.
  const hasUnread = useMemo(() => items.some(n => !n.is_read), [items]);
  useFocusEffect(
    useCallback(() => {
      if (!hasUnread) return;
      // Optimistically update UI first for instant feedback.
      setItems(prev => prev.map(n => ({ ...n, is_read: true })));
      // Persist to backend silently.
      markAllRead(token).catch(() => {
        /* silent */
      });
    }, [hasUnread, token]),
  );

  // A notification is about something in Hopenity (a post, a person, a page):
  // open it there. A message is answered here, in its chat.
  const handlePress = useCallback(
    (item: NotifItem) => {
      if (!item.is_read) {
        setItems(prev => prev.map(n => (n.id === item.id ? { ...n, is_read: true } : n)));
        void markRead(item.id, token).catch(() => undefined);
      }
      if (item.type === 'MESSAGE' && item.actor?.user_id) {
        // The chat list opens it: that finds the existing chat (and its lock) or starts one.
        navigation.navigate('Home');
        setPendingPeerLink({
          peerId: item.actor.user_id,
          displayName: item.actor.name,
          avatarUrl: item.actor.image,
          targetPageId: item.actor_page_id ? String(item.actor_page_id) : null,
        });
        return;
      }
      const postId = item.post_id ?? item.post?.id;
      if (postId) {
        openInHopenity(`/post/${postId}`);
        return;
      }
      if (item.actor_page_id) {
        openInHopenity(`/page/${item.actor_page_id}`);
        return;
      }
      const handle = item.actor?.username?.trim();
      if (handle) {
        openInHopenity(`/${handle}`);
        return;
      }
      if (item.actor?.user_id) openInHopenity(`/user/${item.actor.user_id}`);
    },
    [token, navigation],
  );

  // Call alerts carry only the caller's id: the photo is in the chat list, or else on the server.
  const { conversations } = useChats();
  const [photos, setPhotos] = useState<Record<string, string | null>>({});
  const asked = useRef(new Set<string>());
  const callerPhoto = useCallback(
    (m: MockAlert): string | null => {
      const id = normalizeChatUserId(m.params?.peerUserId as string | undefined);
      if (!id) return null;
      return conversations.find(c => !c.isGroup && normalizeChatUserId(c.peerUserId) === id)?.avatarUrl ?? photos[id] ?? null;
    },
    [conversations, photos],
  );
  useEffect(() => {
    for (const m of mocks) {
      const id = m.category === 'calls' ? normalizeChatUserId(m.params?.peerUserId as string | undefined) : '';
      if (!id || asked.current.has(id) || callerPhoto(m)) continue;
      asked.current.add(id);
      void fetchPerson(id, token).then(p => { if (typeof p !== 'string') setPhotos(prev => ({ ...prev, [id]: p.image })); });
    }
  }, [mocks, callerPhoto, token]);

  // ── One list of rows: Hopenity notifications (real) + calls/bookings/requests/Chithi (mock adapter),
  // grouped Today / Earlier, filtered by the chips.
  type AlertRow = { key: string; category: string; createdAt: string; real?: NotifItem; mock?: MockAlert };
  const grouped = useMemo(() => {
    const rows: AlertRow[] = [];
    // Pages can overlap (a new notification shifts the next page), so the same
    // id can arrive twice; one row per id keeps keys unique.
    const seen = new Set<number>();
    for (const n of items) {
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      rows.push({ key: `n${n.id}`, category: categoryOf(n.type), createdAt: n.created_at, real: n });
    }
    for (const m of mocks) rows.push({ key: m.id, category: m.category, createdAt: new Date(Date.now() - m.agoMin * 60000).toISOString(), mock: m });
    const shown = rows
      .filter(r => filter === 'all' || r.category === filter)
      .sort((x, y) => new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime());
    const today = shown.filter(r => sectionLabel(r.createdAt) === 'Today');
    const earlier = shown.filter(r => sectionLabel(r.createdAt) !== 'Today');
    return [
      ...(today.length ? [{ title: 'Today', data: today }] : []),
      ...(earlier.length ? [{ title: 'Earlier', data: earlier }] : []),
    ];
  }, [items, mocks, filter]);

  const renderItem = useCallback(
    ({ item: row }: { item: AlertRow }) => {
      if (row.mock) {
        const m = row.mock;
        const missed = m.category === 'calls' ? parseMissedCallAlert(m.text) : null;
        const photo = missed ? callerPhoto(m) : null;
        const tint = missed ? callVisual('missed', missed.media, isDark).color : null;
        return (
          <View style={styles.item}>
            {missed ? (
              <View>
                <Avatar uri={photo} name={missed.name} size={52} />
                <View style={[styles.callMark, { backgroundColor: tint! }]}>
                  <CallIcon outcome="missed" media={missed.media} size={11} strokeWidth={2.6} color="#FFFFFF" isDark={isDark} />
                </View>
              </View>
            ) : (
              <View style={[styles.avatar, { backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' }]}>
                {m.category === 'calls' ? (
                  <CallIcon outcome="missed" media="audio" size={22} isDark={isDark} />
                ) : (
                  React.createElement({ bookings: CalendarDays, requests: Users, chithi: Mail }[m.category], { size: 22, color: colors.primary })
                )}
              </View>
            )}
            <View style={styles.itemBody}>
              <RichText
                text={
                  missed
                    ? (missed.media === 'video' ? t.alert_missed_video : t.alert_missed_call).replace('{name}', `*${missed.name}*`)
                    : m.text
                } style={styles.itemMsg} bold={{ fontWeight: '700' }} />
              <Text style={styles.itemTime}>{relativeTime(row.createdAt)}</Text>
            </View>
            <Button
              title={missed ? t.call_back : m.actionLabel}
              size="sm"
              variant={m.tone === 'primary' ? 'primary' : 'secondary'}
              onPress={() => (navigation as any).navigate(m.route, missed ? { ...m.params, displayName: missed.name, avatarUrl: photo } : m.params)}
            />
          </View>
        );
      }
      const item = row.real!;
      // Accept / Reject needs the sender's id; a row without it keeps "Review".
      const isRequest = item.type === 'FRIEND_REQUEST' && !!item.actor?.user_id;
      const outcome = !isRequest
        ? null
        : answered[requestKey(item)] ?? (item.friendship_status === 'ACCEPTED' ? 'friends' : null);
      return (
        <TouchableOpacity
          style={[styles.item, !item.is_read && styles.itemUnread]}
          activeOpacity={0.75}
          onPress={() => handlePress(item)}
          // Otherwise a screen reader cannot reach Accept and Reject inside the row.
          accessible={!isRequest}
        >
          <View style={styles.avatarWrap}>
            <Avatar uri={item.actor?.image} name={item.actor?.name} size={52} />
            {!item.is_read && <View style={styles.unreadDot} />}
          </View>

          <View style={styles.itemBody}>
            <Text
              style={[styles.itemMsg, !item.is_read && styles.itemMsgUnread]}
              numberOfLines={isRequest ? 3 : 2}
            >
              {notifMessage(item, t)}
            </Text>
            <Text
              style={[styles.itemTime, !item.is_read && styles.itemTimeUnread]}
            >
              {relativeTime(item.created_at)}
            </Text>
            {outcome ? (
              <Text style={styles.requestState} accessibilityLiveRegion="polite">
                {outcome === 'friends' ? t.friend_now : t.friend_removed}
              </Text>
            ) : isRequest ? (
              // Under the text, so 320pt phones and Bangla have room.
              <View style={styles.requestActions}>
                <Button title={t.friend_accept} size="sm" variant="primary" style={styles.requestButton} onPress={() => void respond(item, 'accept')} />
                <Button title={t.friend_reject} size="sm" variant="secondary" style={styles.requestButton} onPress={() => void respond(item, 'reject')} />
              </View>
            ) : null}
          </View>
          {isRequest ? null : (
            <Button title={REPLY.has(item.type) ? t.alert_reply : row.category === 'requests' ? 'Review' : 'View'} size="sm" variant="secondary" onPress={() => handlePress(item)} />
          )}
        </TouchableOpacity>
      );
    },
    // styles: without it a theme switch kept the old theme's text colours
    // (dark text on a black background).
    [handlePress, styles, colors, navigation, answered, respond, t, isDark, callerPhoto],
  );

  // ── Skeleton ── (only when loading with no cached data to show)
  if (loading && items.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <LargeTitleHeader title="Alerts" />
        {[...Array(10)].map((_, i) => (
          <SkeletonRow key={i} />
        ))}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <LargeTitleHeader title="Alerts">
        <ChipRow items={FILTERS} active={filter} onChange={setFilter} />
      </LargeTitleHeader>

      {grouped.length === 0 && loadFailed && items.length === 0 ? (
        <ErrorState onRetry={() => void load()} />
      ) : grouped.length === 0 ? (
        <View style={styles.empty}>
          <BellOff size={44} color={colors.placeholder} />
          <Text style={styles.emptyText}>{t.no_notifications}</Text>
        </View>
      ) : (
        // SectionList renders only the rows on screen. The old FlatList had one
        // item per DAY, so "Today" drew every notification at once.
        <SectionList
          sections={grouped}
          keyExtractor={n => n.key}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionLabel}>{section.title}</Text>
          )}
          stickySectionHeadersEnabled={false}
          initialNumToRender={12}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 30 + tabBarSpace }}
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={colors.primary}
            />
          }
        />
      )}
    </SafeAreaView>
  );
};

export default NotificationsScreen;

// ─── Styles ───────────────────────────────────────────────────────────────────

const stylesFunc = (colorss: AppColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      // Prototype list pages sit on --b0 (white / near-black).
      backgroundColor: colorss.white,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: colorss.border,
    },
    title: {
      color: colorss.textPrimary,
      fontSize: 26,
      fontWeight: '700',
    },
    sectionLabel: {
      color: colorss.textSecondary,
      fontSize: 13,
      fontWeight: '600',
      paddingHorizontal: 16,
      paddingTop: 18,
      paddingBottom: 6,
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 12,
    },
    itemUnread: {
      backgroundColor: `${colorss.primary}18`,
      borderLeftWidth: 3,
      borderLeftColor: colorss.primary,
    },
    avatarWrap: {
      position: 'relative',
    },
    avatar: {
      width: 52,
      height: 52,
      borderRadius: 26,
    },
    callMark: {
      position: 'absolute',
      right: -3,
      bottom: -3,
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: colorss.white,
      alignItems: 'center',
      justifyContent: 'center',
    },
    unreadDot: {
      position: 'absolute',
      bottom: 0,
      right: 0,
      width: 13,
      height: 13,
      borderRadius: 7,
      backgroundColor: colorss.primary,
      borderWidth: 2,
      borderColor: colorss.white,
    },
    itemBody: {
      flex: 1,
    },
    itemMsg: {
      fontSize: 14,
      color: colorss.textPrimary,
      lineHeight: 20,
    },
    itemMsgUnread: {
      fontWeight: '700',
    },
    itemTime: {
      fontSize: 12,
      color: colorss.textSecondary,
      marginTop: 4,
    },
    itemTimeUnread: {
      color: colorss.primary,
      fontWeight: '600',
    },
    requestActions: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 8,
    },
    requestButton: {
      flex: 1,
      maxWidth: 160,
      paddingHorizontal: 8,
    },
    requestState: {
      fontSize: 13,
      color: colorss.textSecondary,
      marginTop: 6,
    },
    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
    },
    emptyText: {
      color: colorss.textSecondary,
      fontSize: 15,
    },
  });

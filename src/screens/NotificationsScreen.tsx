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
import { BellOff } from 'lucide-react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import FastImage from '@d11/react-native-fast-image';

import { IC_PROFILE } from '../assets';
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
import { AppColors, useAppTheme } from '../context/ThemeContext';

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

function notifMessage(n: NotifItem): string {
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
      return `${name} sent you a friend request.`;
    case 'FRIEND_REQUEST_ACCEPTED':
      return `${name} accepted your friend request.`;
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
  if (diff < 86400) return 'Today';
  if (diff < 172800) return 'Yesterday';
  if (diff < 604800) return 'This week';
  return 'Earlier';
}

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

const NotificationsScreen: React.FC<Props> = () => {
  const t = useT();
  const token = useAppSelector(s => s.auth.token);
  const userId = useAppSelector(selectHopenityProfile)?.userId ?? 'me';
  const { colors } = useAppTheme();
  const styles = useMemo(() => stylesFunc(colors), [colors]);

  const [items, setItems] = useState<NotifItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await loadNotifications(token);
        setItems(data);
        writeNotificationsCache(userId, data);
      } catch {
        /* keep existing list on error */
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
  // open it there. Message/call types never reach this list.
  const handlePress = useCallback(
    (item: NotifItem) => {
      if (!item.is_read) {
        setItems(prev => prev.map(n => (n.id === item.id ? { ...n, is_read: true } : n)));
        void markRead(item.id, token).catch(() => undefined);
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
    [token],
  );

  // ── Group by section label
  const grouped = useMemo(() => {
    const map = new Map<string, NotifItem[]>();
    const order: string[] = [];
    // Pages can overlap (a new notification shifts the next page), so the same
    // id can arrive twice; one row per id keeps keys unique.
    const seen = new Set<number>();
    for (const n of items) {
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      const sec = sectionLabel(n.created_at);
      if (!map.has(sec)) {
        map.set(sec, []);
        order.push(sec);
      }
      map.get(sec)!.push(n);
    }
    return order.map(sec => ({ title: sec, data: map.get(sec)! }));
  }, [items]);

  const renderItem = useCallback(
    ({ item }: { item: NotifItem }) => (
      <TouchableOpacity
        style={[styles.item, !item.is_read && styles.itemUnread]}
        activeOpacity={0.75}
        onPress={() => handlePress(item)}
      >
        <View style={styles.avatarWrap}>
          <FastImage
            source={item.actor?.image ? { uri: item.actor.image } : IC_PROFILE}
            style={styles.avatar}
          />
          {!item.is_read && <View style={styles.unreadDot} />}
        </View>

        <View style={styles.itemBody}>
          <Text
            style={[styles.itemMsg, !item.is_read && styles.itemMsgUnread]}
            numberOfLines={2}
          >
            {notifMessage(item)}
          </Text>
          <Text
            style={[styles.itemTime, !item.is_read && styles.itemTimeUnread]}
          >
            {relativeTime(item.created_at)}
          </Text>
        </View>
      </TouchableOpacity>
    ),
    // styles: without it a theme switch kept the old theme's text colours
    // (dark text on a black background).
    [handlePress, styles],
  );

  // ── Skeleton ── (only when loading with no cached data to show)
  if (loading && items.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <Text style={styles.title}>{t.notifications}</Text>
        </View>
        {[...Array(10)].map((_, i) => (
          <SkeletonRow key={i} />
        ))}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>{t.notifications}</Text>
      </View>

      {items.length === 0 ? (
        <View style={styles.empty}>
          <BellOff size={44} color={colors.placeholder} />
          <Text style={styles.emptyText}>{t.no_notifications}</Text>
        </View>
      ) : (
        // SectionList renders only the rows on screen. The old FlatList had one
        // item per DAY, so "Today" drew every notification at once.
        <SectionList
          sections={grouped}
          keyExtractor={n => String(n.id)}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionLabel}>{section.title}</Text>
          )}
          stickySectionHeadersEnabled={false}
          initialNumToRender={12}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 30 }}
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
      // `white` resolves to #0A0A0A in dark mode (near-black, not true
      // black) — use the actual background token for a fully black page.
      backgroundColor: colorss.background,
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

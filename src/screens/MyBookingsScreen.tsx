import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { CalendarCheck, Inbox as InboxIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { launchImageLibrary } from 'react-native-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import {
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import { useChats } from '../context/ChatsContext';
import { openHopenityProfile } from '../services/hopenityLinking';
import {
  confirmBooking,
  rejectBooking,
  completeBooking,
  isBookingActive,
  type CallBooking,
} from '../services/premiumCallService';
import {
  getChatForBooking,
  setBookingForChat,
} from '../services/bookingChatMap';
import {
  getOrCreatePeerChatWithInfo,
  uploadChatMedia,
  sendHopenityChatMessage,
} from '../services/chatService';
import { currencyForCountry, convertFromUSD } from '../utils/currency';
import { useColors, type AppColors } from '../context/ThemeContext';
import { Button, EmptyState, ErrorState, NavHeader } from '../ui';
import { BookingRow } from '../components/booking/browse/BookingRow';
import { byMonth, type MonthSection } from '../components/booking/browse/bookingPages';
import { useBookingPages } from '../components/booking/browse/useBookingPages';
import { NextCallCard } from '../components/booking/browse/NextCallCard';
import { ReceivedCard, type PeerInfo } from '../components/booking/browse/ReceivedCard';
import { statusWord, isWishPastDue } from '../components/booking/browse/status';
import { fmtCountdown, fmtDay, fmtTime, useNow } from '../components/booking/caller/format';

import { Dialog } from '../components/AppDialog';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'MyBookings'>;
type Tab = 'booked' | 'received';
type Sub = 'upcoming' | 'past';

/** The room opens, and Join turns pink, this long before the start. */
const ROOM_OPENS_MS = 5 * 60_000;

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function MyBookingsScreen({ navigation }: Props) {
  const c = useColors();
  const s = useMemo(() => sFunc(c), [c]);
  const now = useNow(30_000);
  const insets = useSafeAreaInsets();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const viewerCurrency = currencyForCountry(profile?.country);
  const { conversations } = useChats();

  const [activeTab, setActiveTab] = useState<Tab>('booked');
  const [sub, setSub] = useState<Sub>('upcoming');
  const booked = useBookingPages('caller', token);
  const received = useBookingPages('callee', token);
  const { items: bookedList, refresh: refreshBooked } = booked;
  const { items: receivedList, setItems: setReceivedList, refresh: refreshReceived } = received;
  const [refreshing, setRefreshing] = useState(false);

  // Cache of peer name/avatar by userId — fed from cached conversations first,
  // falling back to a lookup for peers we don't have a chat with locally yet.
  const [peerInfoMap, setPeerInfoMap] = useState<Record<string, PeerInfo>>({});

  // Per-card action states
  const [openingBookingId, setOpeningBookingId] = useState<number | null>(null);
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [uploadingBookingId, setUploadingBookingId] = useState<number | null>(
    null,
  );

  const reload = useCallback(() => Promise.all([refreshBooked(), refreshReceived()]), [refreshBooked, refreshReceived]);

  // Also on return, so a call cancelled, moved or rated on the next screen shows its new status.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  // ── Resolve peer name/avatar for booking cards.
  // Prefer the cached conversation (no network call); fall back to a one-time
  // lookup for peers we don't have a chat with locally yet (booking creation
  // already opens/creates the chat, so this should be rare).
  const fromBookings = useMemo(() => {
    const m: Record<string, PeerInfo> = {};
    for (const b of [...bookedList, ...receivedList])
      for (const p of [b.caller, b.callee]) if (p?.name) m[p.id] = { name: p.name, avatarUrl: p.avatarUrl };
    return m;
  }, [bookedList, receivedList]);

  const getPeerInfo = useCallback(
    (peerId: string): PeerInfo | undefined => {
      if (fromBookings[peerId]) return fromBookings[peerId];
      const fromConvo = conversations.find(cv => cv.peerUserId === peerId);
      if (fromConvo)
        return { name: fromConvo.name, avatarUrl: fromConvo.avatarUrl ?? null };
      return peerInfoMap[peerId];
    },
    [conversations, peerInfoMap, fromBookings],
  );

  useEffect(() => {
    if (!token) return;
    const allPeerIds = [
      ...bookedList.map(b => b.calleeId),
      ...receivedList.map(b => b.callerId),
    ];
    const missing = Array.from(
      new Set(allPeerIds.filter(id => !!id && !getPeerInfo(id))),
    );
    if (missing.length === 0) return;
    let cancelled = false;
    Promise.all(missing.map(id => getOrCreatePeerChatWithInfo(id, token))).then(
      results => {
        if (cancelled) return;
        setPeerInfoMap(prev => {
          const next = { ...prev };
          missing.forEach((id, i) => {
            const info = results[i];
            if (info)
              next[id] = { name: info.peerName, avatarUrl: info.peerAvatarUrl };
          });
          return next;
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [token, bookedList, receivedList, getPeerInfo]);

  // ── Resolve or create the chat for a booking, returns chatId + peer info
  const resolveChatInfo = useCallback(
    async (booking: CallBooking, role: Tab) => {
      const peerId = role === 'booked' ? booking.calleeId : booking.callerId;
      const cached = getChatForBooking(booking.id);
      // Always fetch peer info for fresh name/avatar — POST /api/v1/chats is idempotent.
      const info = await getOrCreatePeerChatWithInfo(peerId, token!);
      if (!info) return null;
      const chatId = cached ?? info.chatId;
      if (!cached) setBookingForChat(chatId, booking.id);
      return { ...info, chatId };
    },
    [token],
  );

  // ── Open chat
  const openChat = useCallback(
    async (booking: CallBooking, role: Tab) => {
      if (!token || openingBookingId != null) return;
      setOpeningBookingId(booking.id);
      try {
        const peerId = role === 'booked' ? booking.calleeId : booking.callerId;
        const info = await resolveChatInfo(booking, role);
        if (!info) return;

        // Build a minimal seed so InboxGate can render immediately even when
        // this chat is not yet in the cached conversations list (e.g. just created
        // or user navigating before the list refreshed).
        const peerName = (info as any).peerName as string | undefined;
        const peerAvatar = (info as any).peerAvatarUrl as
          | string
          | null
          | undefined;
        const seedConversation = {
          id: info.chatId,
          name: peerName ?? '',
          preview: '',
          time: '',
          unreadCount: 0,
          avatarUrl: peerAvatar ?? null,
          peerUserId: peerId,
          messages: [] as any[],
        };

        navigation.navigate('Inbox', {
          conversationId: info.chatId,
          displayName: peerName,
          avatarUrl: peerAvatar ?? null,
          bookingId: booking.id,
          messagingEnabled: booking.messagingEnabled,
          isGroupBooking: booking.callType === 'group',
          seedConversation,
        });
      } finally {
        setOpeningBookingId(null);
      }
    },
    [token, openingBookingId, navigation, resolveChatInfo],
  );

  // ── Accept booking (creator confirms a pending call)
  const handleAccept = useCallback(
    async (booking: CallBooking) => {
      if (!token || acceptingId != null) return;
      setAcceptingId(booking.id);
      try {
        const ok = await confirmBooking(booking.id, token);
        if (ok) {
          setReceivedList(prev =>
            prev.map(b =>
              b.id === booking.id ? { ...b, status: 'CONFIRMED' } : b,
            ),
          );
        } else {
          Dialog.alert('Error', 'Could not confirm booking. Please try again.');
        }
      } finally {
        setAcceptingId(null);
      }
    },
    [token, acceptingId, setReceivedList],
  );

  // ── Reject booking
  const handleReject = useCallback(
    async (booking: CallBooking) => {
      if (!token || rejectingId != null) return;
      Dialog.alert(
        'Decline Booking',
        'Are you sure you want to decline this booking? The caller will be refunded.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Decline',
            style: 'destructive',
            onPress: async () => {
              setRejectingId(booking.id);
              try {
                const ok = await rejectBooking(booking.id, token);
                if (ok) {
                  setReceivedList(prev =>
                    prev.map(b =>
                      b.id === booking.id ? { ...b, status: 'CANCELLED' } : b,
                    ),
                  );
                } else {
                  Dialog.alert(
                    'Error',
                    'Could not decline booking. Please try again.',
                  );
                }
              } finally {
                setRejectingId(null);
              }
            },
          },
        ],
      );
    },
    [token, rejectingId, setReceivedList],
  );

  // ── Hope Wish: pick video, upload, send as message, mark complete
  const handleSendVideoResponse = useCallback(
    async (booking: CallBooking) => {
      if (!token || uploadingBookingId != null) return;

      launchImageLibrary(
        { mediaType: 'video', videoQuality: 'low', selectionLimit: 1 },
        async response => {
          if (response.didCancel || response.errorCode) return;
          const asset = response.assets?.[0];
          if (!asset?.uri) return;

          setUploadingBookingId(booking.id);
          try {
            // Get/create the chat thread
            const info = await resolveChatInfo(booking, 'received');
            if (!info) {
              Dialog.alert(
                'Error',
                'Could not find the chat thread. Please try again.',
              );
              return;
            }

            // Upload video to CDN
            const remoteUri = await uploadChatMedia(asset.uri, 'video', token, { asSent: false });
            if (!remoteUri) {
              Dialog.alert(
                'Upload Failed',
                'Could not upload the video. Please try again.',
              );
              return;
            }

            // Send the video URL as a chat message (renders as video on both sides)
            await sendHopenityChatMessage(info.chatId, remoteUri, token);

            // Mark the booking as completed
            await completeBooking(booking.id, token);

            // Reflect in local state
            setReceivedList(prev =>
              prev.map(b =>
                b.id === booking.id ? { ...b, status: 'COMPLETED' } : b,
              ),
            );

            // Navigate to chat so creator sees the sent video
            navigation.navigate('Inbox', {
              conversationId: info.chatId,
              bookingId: booking.id,
              messagingEnabled: booking.messagingEnabled,
            });
          } finally {
            setUploadingBookingId(null);
          }
        },
      );
    },
    [token, uploadingBookingId, resolveChatInfo, navigation, setReceivedList],
  );

  // Requests that still need an answer come first.
  const receivedSorted = useMemo(() => {
    const waiting = (b: CallBooking) => b.status === 'PENDING' && new Date(b.scheduledAt).getTime() > now;
    return [...receivedList.filter(waiting), ...receivedList.filter(b => !waiting(b))];
  }, [receivedList, now]);
  const waitingCount = receivedList.filter(b => b.status === 'PENDING' && new Date(b.scheduledAt).getTime() > now).length;

  // Booked tab sections.
  const upcoming = useMemo(
    () =>
      bookedList
        .filter(b => !b.isHopeWish && isBookingActive(b, now))
        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    [bookedList, now],
  );
  const wishes = useMemo(() => bookedList.filter(b => b.isHopeWish), [bookedList]);
  const past = useMemo(() => bookedList.filter(b => !b.isHopeWish && !isBookingActive(b, now)), [bookedList, now]);
  const hero = upcoming.find(b => b.status === 'CONFIRMED' || b.status === 'IN_CALL') ?? null;
  const later = upcoming.filter(b => b.id !== hero?.id);
  const wishesActive = wishes.filter(b => (b.status === 'PENDING' || b.status === 'CONFIRMED') && !isWishPastDue(b));
  const earlier = useMemo(
    () =>
      [...past, ...wishes.filter(b => !wishesActive.includes(b))].sort(
        (x, y) => new Date(y.scheduledAt).getTime() - new Date(x.scheduledAt).getTime(),
      ),
    [past, wishes, wishesActive],
  );

  const rowPress = (b: CallBooking) => {
    if (b.status === 'PENDING' && !b.isHopeWish) return navigation.navigate('BookingConfirmed', { bookingId: b.id, pending: true });
    if (b.status === 'NO_SHOW') return navigation.navigate('BookingNoShow', { bookingId: b.id });
    if (b.status === 'COMPLETED' && !b.isHopeWish) return navigation.navigate('BookingRate', { bookingId: b.id });
    return openChat(b, 'booked');
  };

  const bookedRow = (b: CallBooking, index: number, count: number) => {
    const info = getPeerInfo(b.calleeId);
    const st = statusWord(b, c, viewerCurrency);
    const when = new Date(b.scheduledAt);
    const refunded = b.refundedAmount ? convertFromUSD(b.refundedAmount, viewerCurrency).display : null;
    const day = `${fmtDay(when)}, ${fmtTime(when)}`;
    const line =
      b.status === 'NO_SHOW' ? `${fmtDay(when)} · ${refunded ?? 'Full amount'} refunded`
      : b.status === 'CANCELLED' ? `${fmtDay(when)}${refunded ? ` · ${refunded} refunded` : ''}`
      : b.status === 'COMPLETED' && !b.isHopeWish ? `${day} · tap to rate`
      : b.isHopeWish && b.status === 'CONFIRMED' ? `${isWishPastDue(b) ? 'Was due' : 'Due'} ${fmtDay(when)}`
      : b.isHopeWish ? fmtDay(when)
      : day;
    return (
      <BookingRow
        name={info?.name ?? (b.isHopeWish ? 'Creator' : 'Hopenity user')}
        uri={info?.avatarUrl}
        what={b.isHopeWish ? 'Hope Wish video' : `Video call · ${b.durationMinutes} min${b.callType === 'group' ? ' · Group' : ''}`}
        when={line}
        chip={{ kind: st.kind, label: st.label }}
        price={b.totalAmount > 0 ? convertFromUSD(b.totalAmount, viewerCurrency).display : null}
        wish={b.isHopeWish}
        first={index === 0}
        last={index === count - 1}
        busy={openingBookingId === b.id}
        onPress={() => rowPress(b)}
      />
    );
  };

  const heroCard = hero ? (() => {
    const start = new Date(hero.scheduledAt).getTime();
    const left = start - now;
    const live = hero.status === 'IN_CALL' || (hero.status === 'CONFIRMED' && left <= ROOM_OPENS_MS);
    const peer = getPeerInfo(hero.calleeId);
    const st = statusWord(hero, c, viewerCurrency);
    const price = hero.totalAmount > 0 ? ` · ${convertFromUSD(hero.totalAmount, viewerCurrency).display}` : '';
    return (
      <NextCallCard
        name={peer?.name || 'Hopenity user'}
        uri={peer?.avatarUrl}
        meta={`Video call · ${hero.durationMinutes} min${price}`}
        chip={{ kind: st.kind, label: st.label }}
        when={`${fmtDay(new Date(start))}, ${fmtTime(new Date(start))}`}
        hint={`${left > 0 ? `Starts in ${fmtCountdown(left)}` : 'Starting now'}. You can join from ${fmtTime(new Date(start - ROOM_OPENS_MS))}.`}
        joinLabel="Open waiting room"
        joinEnabled={live}
        onJoin={() => navigation.navigate('BookingWaitingRoom', { bookingId: hero.id })}
        onMessage={() => openChat(hero, 'booked')}
        onChange={() => navigation.navigate('BookingReschedule', { bookingId: hero.id })}
        onCancel={() => navigation.navigate('BookingCancel', { bookingId: hero.id })}
      />
    );
  })() : null;

  const sections = useMemo<MonthSection[]>(
    () =>
      sub === 'past'
        ? byMonth(earlier)
        : [
            ...(later.length ? [{ title: hero ? 'Later' : 'Upcoming', data: later }] : []),
            ...(wishesActive.length ? [{ title: 'Hope Wishes in progress', data: wishesActive }] : []),
          ],
    [sub, earlier, later, hero, wishesActive],
  );

  /** Under a list: a spinner while the next page loads, or a way to try again. */
  const footer = (pages: typeof booked) =>
    pages.loadingMore ? (
      <ActivityIndicator style={s.footer} color={c.primary} />
    ) : pages.moreFailed ? (
      <Pressable onPress={() => void pages.loadMore()} accessibilityRole="button" style={s.moreFailed}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.primaryStrong }}>Couldn’t load more. Try again</Text>
      </Pressable>
    ) : undefined;
  const next = (pages: typeof booked) => () => {
    if (pages.more && !pages.moreFailed) void pages.loadMore();
  };
  const emptyIcon = <CalendarCheck size={34} color={c.textSecondary} />;

  return (
    <View style={s.safe}>
      <NavHeader title="My bookings" onBack={() => navigation.goBack()} />

      {/* Only people who also take bookings see Booked / Received. */}
      {receivedList.length > 0 ? (
        <View style={s.segWrap}>
          {(
            [
              { key: 'booked', label: 'Booked', count: 0 },
              { key: 'received', label: 'Received', count: waitingCount },
            ] as { key: Tab; label: string; count: number }[]
          ).map(({ key, label, count }) => (
            <Pressable
              key={key}
              style={[s.seg, activeTab === key && s.segOn]}
              onPress={() => setActiveTab(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === key }}
            >
              <Text style={[s.segText, activeTab === key && { color: c.textPrimary }]}>
                {label}
                {count > 0 ? ` · ${count} new` : ''}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {activeTab === 'booked' ? (
        <View style={[s.segWrap, { marginHorizontal: 14, marginTop: receivedList.length > 0 ? 0 : 14 }]}>
          {([['upcoming', 'Upcoming'], ['past', 'Past']] as [Sub, string][]).map(([k, l]) => (
            <Pressable
              key={k}
              style={[s.seg, sub === k && s.segOn]}
              onPress={() => setSub(k)}
              accessibilityRole="tab"
              accessibilityState={{ selected: sub === k }}
            >
              <Text style={[s.segText, sub === k && { color: c.textPrimary }]}>{l}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {(activeTab === 'booked' ? booked : received).loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color={c.primary} />
          <Text style={s.loadingText}>Loading bookings…</Text>
        </View>
      ) : activeTab === 'booked' ? (
        <SectionList
          key={sub}
          sections={sections}
          keyExtractor={b => String(b.id)}
          renderItem={({ item, index, section }) => bookedRow(item, index, section.data.length)}
          renderSectionHeader={({ section }) => (
            <Text style={s.month} accessibilityRole="header">{section.title}</Text>
          )}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={sub === 'upcoming' ? heroCard ?? undefined : undefined}
          ListFooterComponent={footer(booked)}
          onEndReached={next(booked)}
          onEndReachedThreshold={0.5}
          initialNumToRender={10}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
          ListEmptyComponent={
            booked.failed && !bookedList.length ? (
              <ErrorState
                title="Couldn’t load your bookings"
                onRetry={() => { booked.setLoading(true); void refreshBooked(); }}
              />
            ) : booked.loadingMore || (sub === 'upcoming' && hero) ? undefined : sub === 'upcoming' ? (
              <EmptyState
                icon={emptyIcon}
                title="No upcoming bookings"
                body="When you book a call or Hope Wish, it will appear here."
                action={<Button title="Find someone to book" onPress={() => navigation.navigate('BottomTab', { screen: 'Booking' } as any)} />}
              />
            ) : (
              <EmptyState icon={emptyIcon} title="Nothing yet" body="Finished calls and refunds show up here." />
            )
          }
        />
      ) : (
        <FlatList
          data={receivedSorted}
          keyExtractor={item => String(item.id)}
          onEndReached={next(received)}
          onEndReachedThreshold={0.5}
          ListFooterComponent={footer(received)}
          renderItem={({ item }) => {
            const peerId = item.callerId;
            return (
              <ReceivedCard
                booking={item}
                role={activeTab}
                peerInfo={getPeerInfo(peerId)}
                viewerCurrency={viewerCurrency}
                onPress={() => openChat(item, activeTab)}
                onPressPeer={() => openHopenityProfile(peerId)}
                isOpening={openingBookingId === item.id}
                isAccepting={acceptingId === item.id}
                isRejecting={rejectingId === item.id}
                isUploading={uploadingBookingId === item.id}
                onAccept={() => handleAccept(item)}
                onReject={() => handleReject(item)}
                onSendVideo={() => handleSendVideoResponse(item)}
              />
            );
          }}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
          ListEmptyComponent={
            received.failed ? (
              <ErrorState
                title="Couldn’t load your requests"
                onRetry={() => { received.setLoading(true); void refreshReceived(); }}
              />
            ) : (
              <EmptyState
                icon={<InboxIcon size={34} color={c.textSecondary} />}
                title="No requests yet"
                body="When someone books a call with you, it will appear here."
              />
            )
          }
        />
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const sFunc = (c: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.surface },
    segWrap: { flexDirection: 'row', margin: 14, padding: 3, borderRadius: 12, backgroundColor: c.surface2 },
    seg: { flex: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    segOn: { backgroundColor: c.cardBg },
    segText: { fontSize: 14, fontWeight: '600', color: c.textSecondary },
    list: { paddingTop: 4, paddingBottom: 40 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
    loadingText: { fontSize: 14, color: c.textSecondary },
    month: { fontSize: 13, fontWeight: '600', color: c.textSecondary, paddingHorizontal: 28, paddingTop: 14, paddingBottom: 8 },
    footer: { paddingVertical: 20 },
    moreFailed: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  });

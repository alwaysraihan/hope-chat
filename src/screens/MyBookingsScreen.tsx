import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
  fetchMyBookingsOrNull,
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
import { Avatar, Button, Group, NavHeader, SectionLabel } from '../ui';
import { StatusChip } from '../components/booking/browse/StatusChip';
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
  const [bookedList, setBookedList] = useState<CallBooking[]>([]);
  const [receivedList, setReceivedList] = useState<CallBooking[]>([]);
  const [loadingBooked, setLoadingBooked] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadingReceived, setLoadingReceived] = useState(true);
  const [receivedFailed, setReceivedFailed] = useState(false);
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

  const loadBooked = useCallback(async () => {
    if (!token) return;
    try {
      const data = await fetchMyBookingsOrNull('caller', token);
      setLoadFailed(data == null);
      if (data == null) return;
      setBookedList(
        data.sort(
          (a, b) =>
            new Date(b.scheduledAt).getTime() -
            new Date(a.scheduledAt).getTime(),
        ),
      );
    } catch {
      setLoadFailed(true);
    } finally {
      setLoadingBooked(false);
    }
  }, [token]);

  const loadReceived = useCallback(async () => {
    if (!token) return;
    try {
      const data = await fetchMyBookingsOrNull('callee', token);
      setReceivedFailed(data == null);
      if (data == null) {
        setLoadingReceived(false);
        return;
      }
      setReceivedList(
        data.sort(
          (a, b) =>
            new Date(b.scheduledAt).getTime() -
            new Date(a.scheduledAt).getTime(),
        ),
      );
    } catch {
      setReceivedFailed(true);
    }
    setLoadingReceived(false);
  }, [token]);

  useEffect(() => {
    loadBooked();
    loadReceived();
  }, [loadBooked, loadReceived]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadBooked(), loadReceived()]);
    setRefreshing(false);
  }, [loadBooked, loadReceived]);

  // ── Resolve peer name/avatar for booking cards.
  // Prefer the cached conversation (no network call); fall back to a one-time
  // lookup for peers we don't have a chat with locally yet (booking creation
  // already opens/creates the chat, so this should be rare).
  const getPeerInfo = useCallback(
    (peerId: string): PeerInfo | undefined => {
      const fromConvo = conversations.find(cv => cv.peerUserId === peerId);
      if (fromConvo)
        return { name: fromConvo.name, avatarUrl: fromConvo.avatarUrl ?? null };
      return peerInfoMap[peerId];
    },
    [conversations, peerInfoMap],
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
    [token, acceptingId],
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
    [token, rejectingId],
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
    [token, uploadingBookingId, resolveChatInfo, navigation],
  );

  const currentList = activeTab === 'booked' ? bookedList : receivedList;
  const currentLoading =
    activeTab === 'booked' ? loadingBooked : loadingReceived;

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

  const bookedRow = (b: CallBooking, k: number) => {
    const info = getPeerInfo(b.calleeId);
    const st = statusWord(b, c, viewerCurrency);
    const when = new Date(b.scheduledAt);
    const refunded = b.refundedAmount ? convertFromUSD(b.refundedAmount, viewerCurrency).display : null;
    const day = `${fmtDay(when)}, ${fmtTime(when)}`;
    const title = info?.name ?? (b.isHopeWish ? 'Creator' : 'Hopenity user');
    const subText =
      b.status === 'NO_SHOW' ? `${fmtDay(when)} · ${refunded ?? 'Full amount'} refunded`
      : b.status === 'CANCELLED' ? `${fmtDay(when)}${refunded ? ` · ${refunded} refunded` : ''}`
      : b.status === 'COMPLETED' && !b.isHopeWish ? `${fmtDay(when)} · rate this call`
      : b.isHopeWish && b.status === 'CONFIRMED' ? `Hope Wish · ${isWishPastDue(b) ? 'was due' : 'video due'} ${fmtDay(when)}`
      : b.isHopeWish ? `Hope Wish · ${fmtDay(when)}`
      : day;
    return (
      <Pressable
        key={b.id}
        onPress={() => rowPress(b)}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${subText}. ${st.label}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 64, backgroundColor: pressed ? c.surface2 : 'transparent' })}
      >
        {k > 0 ? <View style={{ position: 'absolute', top: 0, left: 70, right: 0, height: 0.5, backgroundColor: c.hairline }} /> : null}
        <Avatar uri={info?.avatarUrl} name={info?.name} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 15.5, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{title}</Text>
          <Text style={{ fontSize: 13.5, color: c.textSecondary }} numberOfLines={2}>{subText}</Text>
          <View style={{ alignSelf: 'flex-start', marginTop: 6 }}>
            <StatusChip kind={st.kind} label={st.label} />
          </View>
        </View>
      </Pressable>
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

  const bookedBody = (
    <>
      {sub === 'upcoming' ? (
        <>
          {heroCard}
          {later.length ? (
            <>
              <SectionLabel>{hero ? 'Later' : 'Upcoming'}</SectionLabel>
              <Group>{later.map(bookedRow)}</Group>
            </>
          ) : null}
          {wishesActive.length ? (
            <>
              <SectionLabel>Hope Wishes in progress</SectionLabel>
              <Group>{wishesActive.map(bookedRow)}</Group>
            </>
          ) : null}
          {!hero && !later.length && !wishesActive.length ? emptyBox('No upcoming bookings', 'When you book a call or Hope Wish, it will appear here.') : null}
        </>
      ) : earlier.length ? (
        <>
          <SectionLabel>Earlier</SectionLabel>
          <Group>{earlier.map(bookedRow)}</Group>
        </>
      ) : (
        emptyBox('Nothing yet', 'Finished calls and refunds show up here.')
      )}
    </>
  );

  function emptyBox(title: string, body: string) {
    return (
      <View style={s.empty}>
        <Text style={s.emptyTitle}>{title}</Text>
        <Text style={s.emptySub}>{body}</Text>
      </View>
    );
  }

  return (
    <View style={s.safe}>
      <NavHeader title="My bookings" onBack={() => navigation.goBack()} />

      {/* Only people who also take bookings see Booked / Received. */}
      {receivedList.length > 0 ? (
        <View style={s.segWrap}>
          {(
            [
              { key: 'booked', label: 'Booked', count: bookedList.length },
              { key: 'received', label: 'Received', count: receivedList.length },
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
                {count > 0 ? ` (${count})` : ''}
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

      {currentLoading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color={c.primary} />
          <Text style={s.loadingText}>Loading bookings…</Text>
        </View>
      ) : activeTab === 'booked' ? (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
        >
          {loadFailed && !bookedList.length ? (
            <View style={s.empty}>
              <Text style={s.emptyTitle}>Couldn’t load your bookings</Text>
              <Text style={s.emptySub}>Check your connection and try again.</Text>
              <Button
                variant="secondary"
                title="Try again"
                onPress={() => { setLoadingBooked(true); loadBooked(); }}
                style={{ marginTop: 14, alignSelf: 'center', minWidth: 160 }}
              />
            </View>
          ) : bookedBody}
        </ScrollView>
      ) : (
        <FlatList
          data={currentList}
          keyExtractor={item => String(item.id)}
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
            receivedFailed ? (
              <View style={s.empty}>
                <Text style={s.emptyTitle}>Couldn’t load your requests</Text>
                <Text style={s.emptySub}>Check your connection and try again.</Text>
                <Button
                  variant="secondary"
                  title="Try again"
                  onPress={() => { setLoadingReceived(true); loadReceived(); }}
                  style={{ marginTop: 14, alignSelf: 'center', minWidth: 160 }}
                />
              </View>
            ) : emptyBox('No requests yet', 'When someone books a call with you, it will appear here.')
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
    empty: { alignItems: 'center', paddingHorizontal: 40, paddingTop: 70, gap: 10 },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: c.textPrimary, textAlign: 'center' },
    emptySub: { fontSize: 13, color: c.textSecondary, textAlign: 'center', lineHeight: 19 },
  });

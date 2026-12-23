import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  ImageBackground,
  Platform,
  DeviceEventEmitter,
} from 'react-native';
import {
  Day,
  GiftedChat,
  IMessage,
  Message,
  MessageProps,
  Time,
  TimeProps,
} from 'react-native-gifted-chat';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Lock as LockIcon, Phone as PhoneIcon, TriangleAlert, Video as VideoIcon } from 'lucide-react-native';
import { looksLikeSpam } from '../utils/spamCheck';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';

import { InboxProvider, useInbox } from '../context/InboxContext';
import { RequestCard, SentRequestNote, REQUEST_MESSAGE_LIMIT, confirmDeleteRequest } from '../components/message/RequestCard';
import SendPop from '../components/message/SendPop';
import WordEffectOverlay from '../components/WordEffectOverlay';
import { clearChatNotification } from '../services/notifications/messageNotification';
import { clearCallCancelled } from '../services/incomingCall/navigateIncomingCall';
import ChatMessageBox from '../components/message/ChatMessageBox';
import ForwardModal from '../components/message/ForwardModal';
import MessageHeader from '../components/message/MessageHeader';
import CustomInputToolbar from '../components/message/CustomInputToolbar';
import { useColors } from '../hooks/useColors';
import { useAppTheme } from '../context/ThemeContext';
import { getWallpaperSettings, DEFAULT_WALLPAPER } from '../services/v2/expression';
import { RootStackNavigatorParamList } from '../types/navigators';
import type { ConversationSummary } from '../context/ChatsContext';
import { mapChatItemToSummary, useChats, useChatsActions } from '../context/ChatsContext';
import type { ExtendedMessage } from '../components/types/chat';
import { acceptHopenityChatRequest, fetchChatRequests, fetchHopenityChatDirectory, markHopenityChatRead } from '../services/chatService';
import {
  REQUEST_CHANGED_EVENT,
  isLocalRemoval,
  isSameChat,
  requestKey,
  revertAccepted,
  singleFlight,
  upsertAccepted,
  type RequestChange,
} from '../services/messageRequests';
import { useT } from '../hooks/useT';
import { fetchMyBookings } from '../services/premiumCallService';
import { fetchFriendshipStatus } from '../services/friendsService';
import { getBookingForChat } from '../services/bookingChatMap';
import {
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import { ensureCallPermissions } from '../utils/permissions';
import { useAppSelector } from '../hooks/redux';
import { normalizeChatUserId } from '../utils/chatUserId';
import { resolveLiveKitRoomName } from '../utils/livekitRoomId';
import { notifyPeerIncomingHopeChatCall } from '../services/invitePeerToHopeChatCall';
import {
  fetchGroupCallState,
  notifyGroupCall,
  type GroupCallState,
} from '../services/groupService';
import { callSocket } from '../services/callSocket';
import { fetchChatReadReceipts, fetchChatTheme } from '../services/userSettingsService';
import { getEffectiveAppearance, getConvAppearance, setConvAppearance, areChatReceiptsOn, setChatReceiptsOn } from '../services/chatPrefs';
import { withoutSeen } from '../services/chatReceipts';
import { Toast } from '../components/Toast';
import { threadIndexRows } from '../services/search/threadRows';
import { THEME_1, THEME_2, THEME_3, THEME_4, THEME_5 } from '../assets';
import { formatLastSeenLine } from '../utils/formatLastSeen';
import { selectActivePage } from '../redux/features/auth/authSlice';
import { ThreadMemberSheet } from '../components/group/ThreadMemberSheet';
import { ShopSheet } from '../components/message/ShopSheet';
import SharePreviewBar, { type PendingShare } from '../components/message/SharePreviewBar';
import TypingBubble from '../components/message/TypingBubble';

import { Dialog } from '../components/AppDialog';
import { PinBanner } from '../components/group/PinBanner';
import { PinSheet, type PinTarget } from '../components/group/PinSheet';
import MessageMoreSheet from '../components/interactive/MessageMoreSheet';
import ReminderSheet from '../components/interactive/ReminderSheet';
import { getPins, unpinMessage, type Pin } from '../services/v2/pinnedMessages';
import { setMessageActionHandlers, type MessageTarget } from '../services/v2/messageActionBus';
import {
  addReminder,
  dueScheduled,
  indexMessages,
  isSaved,
  saveMessage,
  sendScheduledNow,
  setScheduledSender,
  translationAvailable,
  TRANSLATION_NOT_AVAILABLE,
  unsaveMessage,
} from '../services/v2/interactive';
import ThreadCatchUp from '../components/interactive/ThreadCatchUp';
import { isShopChat } from '../services/v2/shopChat';
import { isChatLocked, isChatUnlocked, lockKeyOf } from '../services/v2/chatLock';
import { getMySendState, onSendBlocked, sendStateCopy, type SendState } from '../services/v2/groupAdmin';
const PRESET_IMAGES: Record<number, number> = {
  1: THEME_1, 2: THEME_2, 3: THEME_3, 4: THEME_4, 5: THEME_5,
};

const CHAT_HOST_STYLE = { flex: 1 } as const;

// Stable identity, and taps on the list must not be swallowed by the keyboard.
const LIST_PROPS = {
  showsVerticalScrollIndicator: false,
  keyboardShouldPersistTaps: 'handled' as const,
  // Long threads were mounting too many rows at once.
  initialNumToRender: 12,
  maxToRenderPerBatch: 8,
  windowSize: 9,
};

/** The message just jumped to from search, pins or saved. */
const HIGHLIGHT_STYLE = { backgroundColor: 'rgba(255,78,140,0.16)' };

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'Inbox'>;

const InboxScreenInner: React.FC<
  Props & { conversation: ConversationSummary; onAcceptRequest: () => Promise<void> }
> = ({ navigation, route, conversation, onAcceptRequest }) => {
  const colorss = useColors();
  const { isDark: wpIsDark } = useAppTheme();
  const t = useT();
  const acceptStyles = useMemo(() => StyleSheet.create({
    banner: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: '#fef3c7',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: '#fcd34d',
      gap: 8,
    },
    bannerText: {
      fontSize: 13,
      color: '#92400e',
      lineHeight: 18,
    },
    pageBanner: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      backgroundColor: `${colorss.primary}15`,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: `${colorss.primary}40`,
      alignItems: 'center' as const,
    },
    pageBannerText: {
      fontSize: 12,
      color: colorss.primary,
    },
    joinCallBanner: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: `${colorss.primary}14`,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: `${colorss.primary}40`,
    },
    joinCallText: {
      flex: 1,
      fontSize: 13,
      color: colorss.textPrimary,
      fontWeight: '600' as const,
    },
    joinCallSub: {
      fontSize: 11,
      color: colorss.textSecondary,
      marginTop: 1,
      fontWeight: '400' as const,
    },
    joinCallBtn: {
      backgroundColor: colorss.primary,
      paddingHorizontal: 16,
      paddingVertical: 7,
      borderRadius: 18,
    },
    joinCallBtnText: {
      color: '#FFFFFF',
      fontWeight: '700' as const,
      fontSize: 13,
    },
  }), [colorss]);
  const token = useAppSelector(selectAuthToken);
  const hopenityProfile = useAppSelector(selectHopenityProfile);
  const activePage = useAppSelector(selectActivePage);
  const { reloadConversations, conversationsRef } = useChatsActions();
  const [tappedSender, setTappedSender] = useState<{ userId: string; name: string } | null>(null);
  const [acceptBusy, setAcceptBusy] = useState(false);
  // Window-y of the chat body. The keyboard offset was a fixed `insets.top + 60`
  // (header only), so whenever a banner sat above the chat — request, sent-request,
  // booking-restricted, "Sending as page" — or the header grew, the composer ended
  // up behind the keyboard by exactly that much. Measured instead.
  const chatHostRef = useRef<View>(null);
  const [chatTopY, setChatTopY] = useState<number | null>(null);
  const measureChatTop = useCallback(() => {
    chatHostRef.current?.measureInWindow((_x, y) => {
      if (Number.isFinite(y)) setChatTopY(prev => (prev === y ? prev : y));
    });
  }, []);
  const [needsAcceptance, setNeedsAcceptance] = useState(
    !!conversation.needsAcceptance,
  );
  // Booking-linked chat: track whether messaging is allowed.
  // Re-synced on every focus so admin toggles from ConversationAction are reflected.
  const [bookingClosed, setBookingClosed] = useState(false);
  const [bookingStatus, setBookingStatus] = useState<string | undefined>();
  const [bookingCancelStatus, setBookingCancelStatus] = useState<string | undefined>();
  const [bookingMessagingEnabled, setBookingMessagingEnabled] = useState(
    route.params.messagingEnabled ?? true,
  );
  // True when the current user is the callee (creator) on the linked booking.
  // Only the callee can toggle messaging — caller should not see the action.
  const [isBookingCallee, setIsBookingCallee] = useState(false);
  // True when the local user sent the initial request and the other side
  // hasn't accepted yet.  We restrict to 1 outgoing message before acceptance
  // to prevent spam and match the "single intro message" UX pattern.
  const isSentRequest = !!conversation.isSentRequest;

  useEffect(() => {
    setNeedsAcceptance(!!conversation.needsAcceptance);
  }, [conversation.needsAcceptance]);

  // Block means no text AND no call — re-checked on every focus so an
  // in-session block/unblock (from Profile or the conversation menu) is reflected.
  const [isBlocked, setIsBlocked] = useState(false);
  // Reading a chat clears its banner — a shade full of messages the user is
  // currently looking at is the classic "notifications feel broken" complaint.
  useFocusEffect(
    useCallback(() => {
      void clearChatNotification(conversation.id);
      return undefined;
    }, [conversation.id]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!token || conversation.isGroup) return undefined;
      const pageId = activePage?.id ? Number(activePage.id) : undefined;
      fetchHopenityChatDirectory(token, { status: 'blocked', limit: 100, ...(pageId != null ? { pageId } : {}) })
        .then(dir => {
          setIsBlocked(dir.chats.some(c => String(c.id) === String(conversation.id)));
        })
        .catch(() => {});
      return undefined;
    }, [token, conversation.id, conversation.isGroup, activePage?.id]),
  );

  // Re-check booking messagingEnabled each time we return to this screen so
  // that an admin toggle in ConversationActionScreen is reflected immediately.
  // Also determine whether this user is the callee so we can conditionally
  // show the messaging toggle in ConversationAction.
  //
  // bookingId may be absent when the user navigates here from the home screen
  // after a session restart. Fall back to the MMKV-persisted mapping that was
  // written when the booking was first made.
  const resolvedBookingId = route.params.bookingId
    ?? getBookingForChat(conversation.id);

  useFocusEffect(
    useCallback(() => {
      const bookingId = resolvedBookingId;
      if (!bookingId || !token) return undefined;
      Promise.all([
        fetchMyBookings('caller', token).catch(() => []),
        fetchMyBookings('callee', token).catch(() => []),
      ]).then(([booked, received]) => {
        const asCallee = received.find(b => b.id === bookingId);
        const booking = asCallee ?? booked.find(b => b.id === bookingId);
        if (booking != null) {
          const ended =
            booking.status === 'CLOSED' || booking.status === 'CANCELLED';
          // The booking card lives in the people's ordinary DM, so an ended
          // booking must not lock that DM: the card already shows the outcome.
          // The creator's messaging toggle only applies while the booking is live.
          setBookingMessagingEnabled(ended ? true : booking.messagingEnabled);
          setBookingStatus(booking.status);
          setBookingCancelStatus(booking.cancelStatus ?? 'NONE');
          setBookingClosed(ended);
        }
        setIsBookingCallee(!!asCallee);
      });
      return undefined;
    }, [resolvedBookingId, token]),
  );

  const handleAcceptRequest = useCallback(async () => {
    if (acceptBusy) return;
    setAcceptBusy(true);
    try {
      await onAcceptRequest();
    } finally {
      setAcceptBusy(false);
    }
  }, [acceptBusy, onAcceptRequest]);

  const {
    messages,
    setText,
    initialText,
    setInitialText,
    user,
    insets,
    refreshTrigger,
    loadingMore,
    loadingFirstPage,
    historyReady,
    hasMore,
    onSend,
    loadEarlier,
    forwardingMessage,
    clearForwarding,
    isEncrypted,
    registerScrollToMessage,
    sellerSheetVisible,
    closeSellerSheet,
    peerIsTyping,
    typingUsers,
    wordEffect,
  } = useInbox();

  // Who is typing, with a face: group members from the thread's profile map, the
  // peer from the conversation row in a 1:1.
  const typingPeople = useMemo(
    () =>
      conversation.isGroup
        ? typingUsers
        : typingUsers.map(p => ({
            ...p,
            name: p.name ?? conversation.name,
            avatar: p.avatar ?? conversation.avatarUrl ?? undefined,
          })),
    [typingUsers, conversation.isGroup, conversation.name, conversation.avatarUrl],
  );
  const renderTypingIndicator = useCallback(
    () => <TypingBubble people={typingPeople} showNames={!!conversation.isGroup} />,
    [typingPeople, conversation.isGroup],
  );

  // ── GiftedChat FlatList ref for reply-tap scroll ───────────────────────────
  const messageContainerRef = useRef<any>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  useEffect(() => {
    if (!highlightId) return undefined;
    const clear = setTimeout(() => setHighlightId(null), 2500);
    return () => clearTimeout(clear);
  }, [highlightId]);


  useEffect(() => {
    registerScrollToMessage((targetId) => {
      // messages is newest-first (GiftedChat order); find the index of the target.
      const idx = (messages as IMessage[]).findIndex(
        m => String(m._id) === String(targetId),
      );
      if (idx < 0 || !messageContainerRef.current) return;
      try {
        messageContainerRef.current.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
      } catch {
        // scrollToIndex can throw when the item is not yet rendered; fall back to offset.
        messageContainerRef.current.scrollToEnd?.({ animated: true });
      }
    });
  }, [messages, registerScrollToMessage]);

  useEffect(() => {
    if (!initialText) return;
    const t = setTimeout(() => setInitialText(''), 100);
    return () => clearTimeout(t);
  }, [initialText, setInitialText]);

  const peerName = route.params.displayName ?? conversation.name;

  /**
   * A group's live call. Drives the "Join call" banner so a member who missed
   * the ring can still walk into the conversation that is already happening —
   * previously the only way in was to press call, which started a rival room.
   */
  const [groupCall, setGroupCall] = useState<GroupCallState | null>(null);
  useEffect(() => {
    if (!conversation.isGroup || !token) {
      setGroupCall(null);
      return;
    }
    let cancelled = false;
    void fetchGroupCallState(conversation.id, token).then(state => {
      if (!cancelled) setGroupCall(state?.active ? state : null);
    });
    const unsub = callSocket.onGroupCallState(evt => {
      if (String(evt.threadId) !== String(conversation.id)) return;
      setGroupCall(
        evt.active
          ? {
              active: true,
              liveKitRoom: evt.liveKitRoom,
              callKind: evt.callKind === 'video' ? 'video' : 'audio',
              startedByUserId: evt.startedByUserId,
              startedByName: evt.startedByName,
              participantCount: evt.participantCount,
            }
          : null,
      );
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [conversation.isGroup, conversation.id, token]);

  const joinGroupCall = useCallback(async () => {
    if (!groupCall?.liveKitRoom) return;
    const kind = groupCall.callKind === 'video' ? 'video' : 'audio';
    if (!(await ensureCallPermissions(kind))) return;
    if (token) {
      // Registers us as a participant and posts "{name} joined the call".
      const res = await notifyGroupCall({
        groupId: conversation.id,
        liveKitRoom: groupCall.liveKitRoom,
        callKind: kind,
        token,
        displayName: peerName,
      });
      if (res?.full) {
        Toast.show(res.message, 'error');
        return;
      }
    }
    navigation.navigate(kind === 'video' ? 'VideoCall' : 'AudioCall', {
      displayName: peerName,
      liveKitRoom: groupCall.liveKitRoom,
      avatarUrl: route.params.avatarUrl ?? conversation.avatarUrl,
      conversationId: conversation.id,
      // Joining an in-progress call: not an outgoing ring.
      callDirection: 'incoming',
      isGroupCall: true,
    });
  }, [
    groupCall,
    token,
    conversation.id,
    conversation.avatarUrl,
    peerName,
    navigation,
    route.params.avatarUrl,
  ]);
  // Group call cards in the thread show "Join" for the call going on now.
  const liveGroupCall = useMemo(
    () => (groupCall?.active ? { startedByName: groupCall.startedByName ?? null, join: () => void joinGroupCall() } : null),
    [groupCall, joinGroupCall],
  );

  const audioRoom = useMemo(
    () =>
      resolveLiveKitRoomName({
        explicitRoom: route.params.liveKitRoom,
        conversationId: conversation.id,
        peerUserId: conversation.peerUserId,
        localUserId: normalizeChatUserId(user._id),
        isGroup: conversation.isGroup,
      }),
    [
      route.params.liveKitRoom,
      conversation.id,
      conversation.peerUserId,
      conversation.isGroup,
      user._id,
    ],
  );

  const headerStatus = useMemo(() => {
    // WhatsApp/Messenger style: the header line becomes "typing…" while they type.
    if (peerIsTyping) {
      const first = conversation.isGroup
        ? (typingPeople[0]?.name ?? '').trim().split(/\s+/)[0]
        : '';
      if (first && typingPeople.length > 1) return `${first} +${typingPeople.length - 1} typing…`;
      return first ? `${first} is typing…` : 'typing…';
    }
    if (conversation.isGroup) {
      const total = conversation.groupMemberCount;
      const online = conversation.groupOnlineCount ?? 0;
      if (!total) return '';
      if (online > 0) return `${total} members, ${online} online`;
      return `${total} members`;
    }
    if (conversation.isOnline === true) {
      return 'Online';
    }
    if (
      conversation.lastSeenAt != null &&
      String(conversation.lastSeenAt).trim() !== ''
    ) {
      return formatLastSeenLine(conversation.lastSeenAt);
    }
    return '';
  }, [
    peerIsTyping,
    typingPeople,
    conversation.isGroup,
    conversation.groupMemberCount,
    conversation.groupOnlineCount,
    conversation.isOnline,
    conversation.lastSeenAt,
  ]);

  // Re-read local appearance whenever the screen comes into focus (e.g. after
  // the user changes their theme or reactions in ThemeScreen / ReactionsScreen).
  const [localAppearance, setLocalAppearance] = useState(
    () => getEffectiveAppearance(conversation.id),
  );
  const convIdRef = useRef(conversation.id);
  convIdRef.current = conversation.id;
  useFocusEffect(
    useCallback(() => {
      setLocalAppearance(getEffectiveAppearance(convIdRef.current));
    }, []),
  );

  // A theme the peer picked while this device was offline never arrived as a
  // socket event — read the shared value once per open.
  const themeIsV2 = !!conversation.isGroup || !conversation.isV1Chat;
  useEffect(() => {
    if (!token || !conversation.id) return undefined;
    let cancelled = false;
    fetchChatTheme(conversation.id, token, themeIsV2)
      .then(remote => {
        const presetId = Number(remote);
        if (cancelled || !Number.isFinite(presetId) || presetId <= 0) return;
        if (getConvAppearance(conversation.id).themePresetId === presetId) return;
        setConvAppearance(conversation.id, { themePresetId: presetId });
        setLocalAppearance(getEffectiveAppearance(conversation.id));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token, conversation.id, themeIsV2]);

  // Read receipts for this chat: the local copy at once (re-read on focus, after chat settings), then the
  // server's, which another device may have changed. Off means no "Seen" here, cached messages included.
  const [receiptsOn, setReceiptsOn] = useState(() => areChatReceiptsOn(conversation.id, themeIsV2));
  useFocusEffect(
    useCallback(() => {
      setReceiptsOn(areChatReceiptsOn(conversation.id, themeIsV2));
    }, [conversation.id, themeIsV2]),
  );
  useEffect(() => {
    if (!token || !conversation.id) return undefined;
    let cancelled = false;
    void fetchChatReadReceipts(conversation.id, token, themeIsV2).then(remote => {
      if (cancelled || remote === null) return;
      setChatReceiptsOn(conversation.id, themeIsV2, remote);
      setReceiptsOn(remote);
    });
    return () => {
      cancelled = true;
    };
  }, [token, conversation.id, themeIsV2]);

  // The peer changed the shared theme while this thread is open: apply it now,
  // not on the next visit.
  useEffect(() => {
    return callSocket.onChatThemeUpdated(({ chatId, theme }) => {
      if (String(chatId) !== String(convIdRef.current)) return;
      const presetId = Number(theme);
      if (!Number.isFinite(presetId) || presetId <= 0) return;
      setConvAppearance(convIdRef.current, { themePresetId: presetId });
      setLocalAppearance(getEffectiveAppearance(convIdRef.current));
    });
  }, []);

  // Chat background priority:
  //   1. Per-conversation custom wallpaper URI (explicitly set for THIS chat)
  //   2. Per-conversation theme preset (picked in ThemeScreen, or synced from
  //      the peer) — preset 1 ("Light") explicitly means no image
  //   3. Server-provided wallpaper / preset from the chat list row
  //
  // The server wallpaper used to come FIRST, so in any chat that had one, every
  // theme the user picked was saved but never shown — "theme change does not
  // work". An explicit choice for this chat now wins.
  //
  // Global theme/wallpaper is intentionally NOT used here — it would bleed into
  // every chat. Global appearance affects the app chrome (dark mode, accent), not
  // individual chat backgrounds.
  const chatWallpaperSource: { uri: string } | number | null = (() => {
    const convPrefs = getConvAppearance(conversation.id);
    if (convPrefs.wallpaperUri) {
      return { uri: convPrefs.wallpaperUri };
    }
    const preset = convPrefs.themePresetId;
    if (preset != null) {
      return preset > 1 && PRESET_IMAGES[preset] ? PRESET_IMAGES[preset] : null;
    }
    if (conversation.remoteWallpaperUrl) {
      return { uri: conversation.remoteWallpaperUrl };
    }
    const remotePreset = conversation.remoteThemePresetId;
    if (remotePreset && remotePreset > 1 && PRESET_IMAGES[remotePreset]) {
      return PRESET_IMAGES[remotePreset];
    }
    return null;
  })();

  // A post handed over from Hopenity's share sheet. Held as state so dismissing
  // it (or sending it) clears the bar without needing a navigation param change.
  const [pendingShare, setPendingShare] = useState<PendingShare | null>(
    route.params.pendingShare ?? null,
  );
  const [sharingPost, setSharingPost] = useState(false);

  // route.params.pendingShare only seeds the initial mount — when this screen is
  // already focused (user shares again into the same open chat), React Navigation
  // merges the new params into the existing route without remounting, so the
  // useState initializer above never re-runs. Sync it live instead.
  useEffect(() => {
    if (route.params.pendingShare) {
      setPendingShare(route.params.pendingShare);
    }
  }, [route.params.pendingShare]);

  const sendPendingShare = useCallback(async () => {
    const share = pendingShare;
    if (!share || sharingPost) return;
    setSharingPost(true);
    try {
      // The post link IS the message — HopeChat renders link previews for it,
      // and it stays readable on any client that does not.
      await onSend([
        {
          _id: String(Date.now()),
          text: share.url,
          createdAt: new Date(),
          user: { _id: user._id },
        } as ExtendedMessage,
      ]);
      setPendingShare(null);
    } finally {
      setSharingPost(false);
    }
  }, [pendingShare, sharingPost, onSend, user._id]);

  /**
   * Props gifted-chat v3 accepts at runtime but does not expose in its public
   * types (this element also passes `placeholder` and `textInputProps`). Spread
   * as a loose record so naming them does not switch on JSX excess-property
   * checking for the whole element.
   *
   * `messagesContainerRef` is the v3 name — it used to be passed as
   * `messageContainerRef`, which the library silently ignored, so reply-tap
   * scroll-to-message never worked.
   */
  const giftedChatCompatProps: Record<string, unknown> = {
    messagesContainerRef: messageContainerRef,
  };

  // The server lets the sender write a few messages before the other side accepts.
  const sentCount = useMemo(() => {
    if (!isSentRequest) return 0;
    const me = normalizeChatUserId(user?._id) || 'me';
    return (messages as ExtendedMessage[]).filter(m => !m.failed && !m.system && normalizeChatUserId((m as any).user?._id) === me).length;
  }, [isSentRequest, messages, user?._id]);
  const sentRequestLocked = isSentRequest && sentCount >= REQUEST_MESSAGE_LIMIT;

  // A warning on a request that has not been accepted: the server's flag, or the same rules on the decrypted text.
  const maybeSpam = useMemo(() => {
    if (!needsAcceptance) return false;
    if (conversation.maybeSpam) return true;
    const me = normalizeChatUserId(user?._id) || 'me';
    return (messages as ExtendedMessage[]).some(m => !m.system && normalizeChatUserId((m as any).user?._id) !== me && looksLikeSpam(m.text));
  }, [needsAcceptance, conversation.maybeSpam, messages, user?._id]);

  const handleDeleteRequest = useCallback(() => {
    confirmDeleteRequest({
      chatId: conversation.id,
      name: conversation.name,
      v2: !conversation.isV1Chat,
      token,
      onDeleted: () => {
        void reloadConversations();
        navigation.goBack();
      },
    });
  }, [conversation.id, conversation.name, conversation.isV1Chat, token, reloadConversations, navigation]);

  // Announcement mode or a mute: the composer becomes a read-only line instead of letting people type.
  const [sendState, setSendState] = useState<SendState>({ canSend: true });
  const sendGroupId = String(conversation.id);
  const myUserId = String(user._id);
  useFocusEffect(
    useCallback(() => {
      if (!conversation.isGroup || !token) return undefined;
      let live = true;
      getMySendState(sendGroupId, myUserId).then(st => { if (live) setSendState(st); }).catch(() => undefined);
      const off = onSendBlocked(sendGroupId, st => setSendState(st));
      return () => { live = false; off(); };
    }, [conversation.isGroup, token, sendGroupId, myUserId]),
  );
  // A timed mute ends by itself: unlock then.
  useEffect(() => {
    if (sendState.canSend || sendState.reason !== 'muted' || sendState.mutedUntil == null || sendState.mutedUntil === Infinity) return undefined;
    const ms = sendState.mutedUntil - Date.now();
    if (ms <= 0) { setSendState({ canSend: true }); return undefined; }
    const t = setTimeout(() => setSendState({ canSend: true }), Math.min(ms, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [sendState]);
  const readOnlyCopy = sendStateCopy(sendState);

  const jumpRef = useRef<(id: string) => void>(() => {});
  const renderInputToolbar = useCallback(
    (p: unknown) => needsAcceptance ? (
      <RequestCard
        name={conversation.name}
        busy={acceptBusy}
        onAccept={handleAcceptRequest}
        onDelete={handleDeleteRequest}
        onBlock={() => navigation.navigate('BlockedUser', { chatId: conversation.id, peerName: conversation.name, isBlocked: false, useV2: !conversation.isV1Chat, isRequest: true })}
      />
    ) : (
      <>
        <ThreadCatchUp chatId={String(conversation.id)} unread={conversation.unreadCount ?? 0} onOpenMessage={id => jumpRef.current(id)} />
        {pendingShare ? (
          <SharePreviewBar
            share={pendingShare}
            sending={sharingPost}
            onSend={sendPendingShare}
            onDismiss={() => setPendingShare(null)}
          />
        ) : null}
        {isSentRequest && sentCount > 0 ? (
          <SentRequestNote name={conversation.name} left={Math.max(0, REQUEST_MESSAGE_LIMIT - sentCount)} />
        ) : null}
        {/* At the limit the server refuses more messages, so the note replaces the composer. */}
        {readOnlyCopy ? (
          <View
            accessibilityRole="alert"
            accessibilityLabel={readOnlyCopy}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, paddingHorizontal: 20, backgroundColor: colorss.surface }}
          >
            <LockIcon size={16} color={colorss.textSecondary} />
            <Text style={{ color: colorss.textSecondary, fontSize: 14.5, fontWeight: '600' }}>{readOnlyCopy}</Text>
          </View>
        ) : sentRequestLocked ? null : <CustomInputToolbar {...(p as object)} shopChat={isShopChat(conversation)} shopId={(conversation as any).shopId ?? conversation.peerUserId ?? undefined} />}
      </>
    ),
    [pendingShare, sharingPost, sendPendingShare, conversation, needsAcceptance, acceptBusy, handleAcceptRequest, handleDeleteRequest, isSentRequest, sentCount, sentRequestLocked, navigation, readOnlyCopy, colorss],
  );

  const renderTime = useCallback((props: TimeProps<IMessage>) => {
    const msg = props.currentMessage;
    if (
      !msg ||
      msg._id === 'system-logo' ||
      msg.system ||
      (msg as ExtendedMessage).threadIntro
    ) {
      return null;
    }
    return (
      <Time
        {...props}
        timeTextStyle={{
          left: { color: colorss.textSecondary },
          right: { color: 'rgba(255,255,255,0.75)' },
        }}
      />
    );
  }, []);

  // The header's call handlers, so a call card's "Call back" places the
  // exact same call (same checks, same permissions) without re-rendering rows.
  const callActionsRef = useRef<{ audio?: () => void; video?: () => void }>({});

  const renderMessage = useCallback(
    (props: MessageProps<IMessage>) => {
      const raw = props.currentMessage as ExtendedMessage;
      if (raw.threadIntro) {
        // History still loading: a spinner, not the "new chat" intro.
        if (loadingFirstPage) {
          return (
            <View style={{ paddingVertical: 48, alignItems: 'center' }} accessibilityLabel="Loading messages">
              <ActivityIndicator />
            </View>
          );
        }
        return (
          <ChatMessageBox
            {...props}
            refreshTrigger={refreshTrigger}
            onPressReactions={() => navigation.navigate('Reactions')}
          />
        );
      }
      if ((props.currentMessage as IMessage)?.system) {
        return (
          <ChatMessageBox
            {...props}
            position="left"
            refreshTrigger={refreshTrigger}
            onPressReactions={() => navigation.navigate('Reactions')}
          />
        );
      }
      const ext = raw as ExtendedMessage;
      const localId =
        normalizeChatUserId(user?._id) ||
        normalizeChatUserId(hopenityProfile?.userId) ||
        '';
      const senderRaw = String(props.currentMessage?.user?._id ?? '');
      const senderId = normalizeChatUserId(senderRaw) || senderRaw;
      const hint = ext.outgoingHint;
      const matchIds = (): boolean => {
        if (!localId || !senderId) return false;
        if (localId === senderId) return true;
        if (
          /^\d+$/.test(localId) &&
          /^\d+$/.test(senderId) &&
          Number(localId) === Number(senderId)
        ) {
          return true;
        }
        return false;
      };
      const idEq = (a: string, b: string): boolean => {
        if (!a || !b) return false;
        if (a === b) return true;
        if (/^\d+$/.test(a) && /^\d+$/.test(b) && Number(a) === Number(b)) {
          return true;
        }
        return false;
      };
      let isOwn: boolean;
      if (hint === true) {
        isOwn = true;
      } else if (hint === false) {
        isOwn = false;
      } else {
        const peerRaw = conversation.peerUserId
          ? String(conversation.peerUserId)
          : '';
        const peerId = peerRaw ? normalizeChatUserId(peerRaw) || peerRaw : '';
        if (
          peerId &&
          senderId &&
          (idEq(senderId, peerId) || idEq(senderRaw, peerRaw))
        ) {
          isOwn = false;
        } else if (localId && senderId && idEq(senderId, localId)) {
          isOwn = true;
        } else {
          isOwn = matchIds();
        }
      }
      const position: 'left' | 'right' = isOwn ? 'right' : 'left';
      return (
        <View style={String(ext._id) === highlightId ? HIGHLIGHT_STYLE : undefined}>
        <SendPop active={isOwn && !!ext.pending}>
        <ChatMessageBox
          {...props}
          currentMessage={receiptsOn ? props.currentMessage : (withoutSeen(raw) as IMessage)}
          position={position}
          isGroup={conversation.isGroup}
          refreshTrigger={refreshTrigger}
          onPressReactions={() => navigation.navigate('Reactions')}
          onCallBack={kind => callActionsRef.current[kind]?.()}
          liveGroupCall={liveGroupCall}
          onSenderPress={(tappedId, senderName) => {
            // 'unknown' means the sender couldn't be matched; there is no
            // profile or chat to open for it.
            if (!tappedId || tappedId === 'unknown') return;
            setTappedSender({ userId: tappedId, name: senderName });
          }}
        />
        </SendPop>
        </View>
      );
    },
    [
      refreshTrigger,
      loadingFirstPage,
      highlightId,
      navigation,
      token,
      user?._id,
      hopenityProfile?.userId,
      conversation.peerUserId,
      conversation.isGroup,
      liveGroupCall,
      receiptsOn,
    ],
  );

  // ── HopeChat 2.0: pins, message "More", scheduled sends, search index, jump ──
  const chatId = String(conversation.id);
  const pinsV1 = !conversation.isGroup && !!conversation.isV1Chat;
  const pinsRoute = {
    chatId,
    kind: conversation.isGroup ? ('GROUP' as const) : ('DM' as const),
    canUnpin: true,
    isV1Chat: pinsV1,
    peerUserId: conversation.peerUserId ? String(conversation.peerUserId) : undefined,
  };
  const [pins, setPins] = useState<Pin[]>([]);
  const loadPins = useCallback(() => {
    getPins(chatId, conversation.peerUserId ?? undefined, pinsV1).then(setPins).catch(() => setPins([]));
  }, [chatId, conversation.peerUserId, pinsV1]);
  // Refresh the banner when someone else pins or unpins, or a message is deleted.
  useEffect(() => {
    const offPinned = callSocket.onMessagePinned(e => {
      if (e.chatId === chatId && e.v1 === pinsV1) loadPins();
    });
    const offDeleted = callSocket.onMessageDeleted(e => {
      if (String(e.chatId) === chatId) loadPins();
    });
    return () => {
      offPinned();
      offDeleted();
    };
  }, [chatId, pinsV1, loadPins]);
  useFocusEffect(
    useCallback(() => {
      loadPins();
      return undefined;
    }, [loadPins]),
  );
  const [pinTarget, setPinTarget] = useState<PinTarget | null>(null);
  const [moreTarget, setMoreTarget] = useState<MessageTarget | null>(null);
  const [remindTarget, setRemindTarget] = useState<MessageTarget | null>(null);
  useEffect(() => {
    setMessageActionHandlers({
      onPin: m => setPinTarget({ messageId: m.messageId, text: m.text, senderName: m.senderName || (m.isOwn ? 'You' : peerName) }),
      onUnpin: m => {
        setPins(prev => prev.filter(p => p.messageId !== m.messageId));
        unpinMessage(chatId, m.messageId, pinsV1)
          .then(ok => { if (!ok) loadPins(); })
          .catch(() => loadPins());
      },
      isPinned: id => pins.some(p => p.messageId === id),
      onMore: m => setMoreTarget(m),
    });
    return () => setMessageActionHandlers(null);
  }, [peerName, pins, chatId, pinsV1, loadPins]);

  const scrollToLoaded = useCallback(
    (targetId: string): boolean => {
      const idx = (messages as IMessage[]).findIndex(m => String(m._id) === String(targetId));
      if (idx < 0 || !messageContainerRef.current) return false;
      try {
        messageContainerRef.current.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
      } catch {
        /* handled by onScrollToIndexFailed */
      }
      setHighlightId(String(targetId));
      return true;
    },
    [messages],
  );
  const scrollRef = useRef(scrollToLoaded);
  scrollRef.current = scrollToLoaded;

  // A message that is not loaded yet goes through the route param, which pages back to it.
  const jumpToMessage = useCallback(
    (targetId: string) => {
      if (!scrollRef.current(targetId)) navigation.setParams({ jumpToMessageId: String(targetId) });
    },
    [navigation],
  );
  jumpRef.current = jumpToMessage;

  const jumpId = route.params.jumpToMessageId;
  /** Paging state of the current jump: how many pages, and the size of the thread at the last request. */
  const jumpPaging = useRef({ id: '', pages: 0, size: -1 });
  const jumpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (jumpTimer.current) clearTimeout(jumpTimer.current);
  }, []);
  useEffect(() => {
    if (!jumpId) return;
    if (jumpPaging.current.id !== jumpId) jumpPaging.current = { id: jumpId, pages: 0, size: -1 };
    const size = messages.length;
    if ((messages as IMessage[]).some(m => String(m._id) === String(jumpId))) {
      // Let the list lay out first. Clearing the param lets the same message be jumped to again.
      jumpTimer.current = setTimeout(() => {
        scrollRef.current(jumpId);
        navigation.setParams({ jumpToMessageId: undefined });
      }, 350);
      return;
    }
    if (!historyReady || loadingMore) return;
    const paging = jumpPaging.current;
    // Stop when the history ran out, a page brought nothing (offline), or it is very far back.
    if (hasMore && paging.pages < 60 && paging.size !== size) {
      paging.pages += 1;
      paging.size = size;
      loadEarlier();
    } else {
      jumpPaging.current = { id: '', pages: 0, size: -1 };
      Toast.info(t.message_gone);
      navigation.setParams({ jumpToMessageId: undefined });
    }
  }, [jumpId, messages, historyReady, hasMore, loadingMore, loadEarlier, navigation, t]);

  // FlatList cannot jump to a row it has not measured: go near it, then try again.
  const listProps = useMemo(
    () => ({
      ...LIST_PROPS,
      onScrollToIndexFailed: (info: { index: number; averageItemLength: number }) => {
        messageContainerRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
        setTimeout(() => {
          try {
            messageContainerRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 });
          } catch {
            /* stay near */
          }
        }, 250);
      },
    }),
    [],
  );

  // Local search index, kept on this phone.
  useEffect(() => {
    const { rows, removed } = threadIndexRows(messages as ExtendedMessage[]);
    if (rows.length || removed.length) indexMessages(chatId, rows, removed);
  }, [messages, chatId]);

  // Scheduled messages for this chat send from here (the thread encrypts at send time).
  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;
  const userIdRef = useRef(user._id);
  userIdRef.current = user._id;
  useEffect(() => {
    setScheduledSender(async m => {
      if (String(m.chatId) !== chatId) return false;
      onSendRef.current([
        { _id: `sched-${m.id}`, text: m.text, createdAt: new Date(), user: { _id: userIdRef.current } } as ExtendedMessage,
      ]);
      return true;
    });
    const flush = () => {
      dueScheduled()
        .filter(m => String(m.chatId) === chatId)
        .forEach(m => void sendScheduledNow(m));
    };
    flush();
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') flush();
    });
    return () => {
      sub.remove();
      setScheduledSender(null);
    };
  }, [chatId]);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colorss.cardBg,
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <MessageHeader
        name={peerName}
        isVerified={!conversation.isGroup && !!conversation.peerIsVerified}
        status={headerStatus}
        avatarUri={route.params.avatarUrl ?? conversation.avatarUrl}
        isEncrypted={isEncrypted}
        onJoinCall={conversation.isGroup && groupCall?.active ? () => void joinGroupCall() : undefined}
        joinCallKind={groupCall?.callKind === 'video' ? 'video' : 'audio'}
        onProfilePress={() => {
          if (conversation.isGroup) {
            navigation.navigate('GroupInfo', {
              groupId: conversation.id,
              conversationId: conversation.id,
            });
          } else {
            navigation.navigate('ConversationAction', {
              conversationId: conversation.id,
              conversationName: peerName,
              isGroup: conversation.isGroup,
              isV1Chat: conversation.isV1Chat,
              peerUserId: conversation.peerUserId ?? undefined,
              isPinned: !!conversation.pinned,
              isMuted: !!conversation.isMuted,
              bookingId: resolvedBookingId,
              messagingEnabled: bookingMessagingEnabled,
              bookingStatus,
              bookingCancelStatus,
              isBookingCallee,
            });
          }
        }}
        onBackPress={() => {
          // Opened from the requests list: go back to it, not to Chats.
          const routes = navigation.getState()?.routes ?? [];
          if (routes[routes.length - 2]?.name === 'MessageRequests') navigation.goBack();
          else navigation.navigate('BottomTab', { screen: 'Home' });
        }}
        // Calls are blocked on REQUESTED conversations (both directions) —
        // the chat must be accepted before voice/video calls are allowed.
        // Booking callers (the person who booked) also cannot initiate calls —
        // only the callee (expert) can call when the scheduled time arrives.
        onAudioCall={(callActionsRef.current.audio = needsAcceptance || isSentRequest ? undefined : async () => {
          if (isBlocked) {
            Toast.info("You can't call this user — you've blocked them.");
            return;
          }
          if (resolvedBookingId && !isBookingCallee) {
            Toast.info("You can't call directly. The expert will call you at the scheduled time.");
            return;
          }
          // Ask before ringing the peer — a denial here must not leave them
          // with a ringing call we can never join.
          if (!(await ensureCallPermissions('audio'))) return;
          // Placing a call in a room we ourselves marked cancelled (previous
          // attempt) must not be suppressed — room names repeat for a pair.
          clearCallCancelled(audioRoom);
          const isGroupDispatch = conversation.isGroup || !!route.params.isGroupBooking;
          // A group has ONE call: the server hands back the room of a call that
          // is already running, so this joins it rather than opening a second
          // room beside the people already talking.
          let dispatchRoom = audioRoom;
          if (isGroupDispatch) {
            if (token) {
              const res = await notifyGroupCall({
                groupId: conversation.id,
                liveKitRoom: audioRoom,
                callKind: 'audio',
                token,
                displayName: peerName,
              });
              if (res?.full) {
                Toast.show(res.message, 'error');
                return;
              }
              if (res?.liveKitRoom) dispatchRoom = res.liveKitRoom;
            }
          } else {
            // Stop on a deliberate refusal — see notifyPeerIncomingHopeChatCall.
            const ring = await notifyPeerIncomingHopeChatCall({
              token,
              conversationId: conversation.id,
              liveKitRoom: audioRoom,
              callKind: 'audio',
            });
            if (!ring.ok && ring.refused) {
              Toast.show(ring.message, 'error');
              return;
            }
          }
          navigation.navigate('AudioCall', {
            displayName: peerName,
            liveKitRoom: dispatchRoom,
            avatarUrl: route.params.avatarUrl ?? conversation.avatarUrl,
            conversationId: conversation.id,
            peerUserId: conversation.peerUserId ?? undefined,
            callDirection: 'outgoing',
            isGroupCall: isGroupDispatch,
          });
        })}
        onVideoCall={(callActionsRef.current.video = needsAcceptance || isSentRequest ? undefined : async () => {
          if (isBlocked) {
            Toast.info("You can't call this user — you've blocked them.");
            return;
          }
          if (resolvedBookingId && !isBookingCallee) {
            Toast.info("You can't call directly. The expert will call you at the scheduled time.");
            return;
          }
          // Ask before ringing the peer — a denial here must not leave them
          // with a ringing call we can never join.
          if (!(await ensureCallPermissions('video'))) return;
          // Placing a call in a room we ourselves marked cancelled (previous
          // attempt) must not be suppressed — room names repeat for a pair.
          clearCallCancelled(audioRoom);
          const isGroupDispatch = conversation.isGroup || !!route.params.isGroupBooking;
          // Join the group's live call when there is one — see the audio path.
          let dispatchRoom = audioRoom;
          if (isGroupDispatch) {
            if (token) {
              const res = await notifyGroupCall({
                groupId: conversation.id,
                liveKitRoom: audioRoom,
                callKind: 'video',
                token,
                displayName: peerName,
              });
              if (res?.full) {
                Toast.show(res.message, 'error');
                return;
              }
              if (res?.liveKitRoom) dispatchRoom = res.liveKitRoom;
            }
          } else {
            const ring = await notifyPeerIncomingHopeChatCall({
              token,
              conversationId: conversation.id,
              liveKitRoom: audioRoom,
              callKind: 'video',
            });
            if (!ring.ok && ring.refused) {
              Toast.show(ring.message, 'error');
              return;
            }
          }
          navigation.navigate('VideoCall', {
            displayName: peerName,
            liveKitRoom: dispatchRoom,
            avatarUrl: route.params.avatarUrl ?? conversation.avatarUrl,
            conversationId: conversation.id,
            peerUserId: conversation.peerUserId ?? undefined,
            callDirection: 'outgoing',
            isGroupCall: isGroupDispatch,
          });
        })}
        onMorePress={() =>
          navigation.navigate('ConversationAction', {
            conversationId: conversation.id,
            conversationName: peerName,
            isGroup: conversation.isGroup,
            isV1Chat: conversation.isV1Chat,
            peerUserId: conversation.peerUserId ?? undefined,
            isPinned: !!conversation.pinned,
            isMuted: !!conversation.isMuted,
            bookingId: resolvedBookingId,
            messagingEnabled: bookingMessagingEnabled,
            bookingStatus,
            bookingCancelStatus,
            isBookingCallee,
          })
        }
      />

      <PinBanner
        pins={pins}
        onJump={jumpToMessage}
        onOpenList={() =>
          navigation.navigate('PinnedMessages', pinsRoute)
        }
      />

      {maybeSpam ? (
        <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colorss.surface2 }}>
          <TriangleAlert size={18} color={colorss.error} />
          <Text style={{ flex: 1, color: colorss.textPrimary, fontSize: 13.5, lineHeight: 18 }}>
            This request may be spam. Don’t open links or send money or codes.
          </Text>
        </View>
      ) : null}

      {/* A call is live in this group — offer to walk into it. */}
      {conversation.isGroup && groupCall?.active ? (
        <View style={acceptStyles.joinCallBanner}>
          {groupCall.callKind === 'video' ? (
            <VideoIcon size={18} color={colorss.primary} />
          ) : (
            <PhoneIcon size={18} color={colorss.primary} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={acceptStyles.joinCallText} numberOfLines={1}>
              {groupCall.callKind === 'video' ? 'Video call' : 'Audio call'} in
              progress
            </Text>
            <Text style={acceptStyles.joinCallSub} numberOfLines={1}>
              {groupCall.participantCount > 0
                ? `${groupCall.participantCount} in the call`
                : `Started by ${groupCall.startedByName ?? 'someone'}`}
            </Text>
          </View>
          <TouchableOpacity
            style={acceptStyles.joinCallBtn}
            onPress={() => void joinGroupCall()}
            activeOpacity={0.8}
          >
            <Text style={acceptStyles.joinCallBtnText}>Join</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {activePage && (
        <View style={acceptStyles.pageBanner}>
          <Text style={acceptStyles.pageBannerText}>
            Sending as <Text style={{ fontWeight: '700' }}>{activePage.name}</Text>
          </Text>
        </View>
      )}

      {(() => {
        const messagingRestrictedBanner = !bookingMessagingEnabled ? (
          <View style={acceptStyles.banner}>
            <Text style={acceptStyles.bannerText}>
              {bookingClosed
                ? '✓ This booking has ended. The conversation is read-only history.'
                : '🚫 Messaging has been restricted for this booking.'}
            </Text>
          </View>
        ) : null;

        const inputLocked = sentRequestLocked || !bookingMessagingEnabled;

        const mainChat = (
          <GiftedChat
            // gifted-chat v3 renamed this to messagesContainerRef; the old name was
            // silently ignored, so reply-tap scroll-to-message never worked.
            // gifted-chat v3 renamed this to messagesContainerRef; the old name was
            // silently ignored, so reply-tap scroll-to-message never worked. Cast
            // because several other props on this element (placeholder,
            // textInputProps) are outside the library's public types, and naming a
            // valid prop directly turns on excess-property checking for all of them.
            {...giftedChatCompatProps}
            // `placeholder` is not a GiftedChat v3 prop — it belongs to the text
            // input. Passing it at the top level was silently ignored, which is
            // why the composer always read "Type here…" even when the thread was
            // locked awaiting acceptance.
            textInputProps={{
              // gifted-chat v3 has no onInputTextChanged; this is the hook it
              // actually calls, and it drives the typing indicator.
              onChangeText: setText,
              editable: !inputLocked,
              placeholder: needsAcceptance
                ? 'Reply to accept…'
                : sentRequestLocked
                  ? 'Waiting for them to accept…'
                  : !bookingMessagingEnabled
                    ? bookingClosed
                      ? 'This booking has ended…'
                      : 'Messaging restricted for this booking…'
                    : 'Message',
            }}
            messages={messages as unknown as IMessage[]}
            // ALWAYS pass text. This used to be a conditional spread —
            // `{...(initialText ? { text: initialText } : {})}` — which flipped
            // GiftedChat between controlled and uncontrolled at runtime: it was
            // controlled while initialText was set, then went uncontrolled 100ms
            // later when initialText cleared. GiftedChat's internal text state
            // reset to '' on that switch, so the toolbar saw props.text === ''
            // while characters were still on screen, and swapped the Send button
            // for the thumbs-up. Controlled throughout, driven by
            // onInputTextChanged below.
            // GiftedChat stays UNCONTROLLED.
            //
            // Passing `text` made it controlled, but nothing in this app ever
            // clears that state after a send — so the prop fought the composer's
            // own value and wiped what the user was typing. The send button's
            // dependence on props.text is handled inside CustomInputToolbar
            // instead, which falls back to the context value.
            //
            // Do NOT reintroduce a conditional `{...(cond ? { text } : {})}`
            // either: flipping controlled/uncontrolled at runtime is what made
            // the Send button disappear mid-typing.
            onSend={(msgs: IMessage[]) => onSend(msgs as ExtendedMessage[])}
            user={{
              _id: normalizeChatUserId(user?._id) || 'me',
              name: typeof user?.name === 'string' ? user.name : undefined,
            }}
            renderTime={renderTime}
            renderAvatar={() => null}
            minComposerHeight={36}
            maxComposerHeight={132}
            renderInputToolbar={renderInputToolbar}
            renderMessage={renderMessage}
            isTyping={peerIsTyping}
            renderTypingIndicator={renderTypingIndicator}
            listProps={listProps}
            // gifted-chat v3 replaced the old loadEarlier/infiniteScroll/
            // onLoadEarlier/isLoadingEarlier props with this single object —
            // the old names are silently ignored (same pattern as the
            // messagesContainerRef rename noted above), which meant scrolling
            // up to load older history never actually triggered a fetch.
            renderLoadEarlier={() => <></>}
            loadEarlierMessagesProps={{
              isAvailable: hasMore,
              isLoading: loadingMore,
              isInfiniteScrollEnabled: true,
              onPress: loadEarlier,
            }}
            timeFormat="LT"
            renderDay={(props: any) => {
              const systemMessageId = '__hopenity_thread_intro';
              if (props.currentMessage?._id === systemMessageId) {
                return null;
              }

              return (
                <Day
                  {...props}
                  textProps={{
                    style: {
                      fontSize: 12,
                      fontWeight: '600',
                      color: colorss.textSecondary,
                    },
                  }}
                  containerStyle={{ marginTop: 12, marginBottom: 8 }}
                  wrapperStyle={{
                    backgroundColor: colorss.glass,
                    borderRadius: 11,
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                  }}
                />
              );
            }}
            // Measured window-y of the chat body (see chatTopY). `automaticOffset`
            // (Sep 29) mis-measured the chat's window position and left the
            // input toolbar under the keyboard.
            // Android: measureInWindow's y starts BELOW the status bar, while
            // keyboard-controller's screen height (which this offset is
            // subtracted from) includes it — add it back, or the composer sits
            // a status-bar-height under the keyboard.
            keyboardAvoidingViewProps={{
              keyboardVerticalOffset:
                chatTopY == null
                  ? insets.top + 60
                  : chatTopY + (Platform.OS === 'android' ? insets.top : 0),
            }}
          />
        );
        const chatHost = (
          <View ref={chatHostRef} style={CHAT_HOST_STYLE} collapsable={false} onLayout={measureChatTop}>
            {mainChat}
          </View>
        );

        // Saved by Theme > Wallpaper (colour / blur / dim): the thread must match its preview.
        const wp = getWallpaperSettings(conversation.id);
        const wpCustom =
          !!wp.color || wp.blur !== DEFAULT_WALLPAPER.blur || wp.dim !== DEFAULT_WALLPAPER.dim ||
          wp.darkDim !== DEFAULT_WALLPAPER.darkDim;
        const wpDimPct = Math.min(90, wp.dim + (wpIsDark ? wp.darkDim : 0));
        const wpDim = wpCustom && wpDimPct > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: `rgba(0,0,0,${wpDimPct / 100})` }} />
        ) : null;
        if (wp.color && !chatWallpaperSource) {
          return (
            <View style={{ flex: 1, backgroundColor: wp.color }}>
              {wpDim}
              {messagingRestrictedBanner}
              {chatHost}
            </View>
          );
        }
        return chatWallpaperSource ? (
          <ImageBackground
            source={chatWallpaperSource}
            style={{ flex: 1, backgroundColor: wp.color ?? colorss.cardBg }}
            imageStyle={{ opacity: wpCustom ? 1 : 0.4 }}
            blurRadius={wpCustom ? wp.blur : 0}
          >
            {wpDim}
            <View
              style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.02)' }}
            >
              {messagingRestrictedBanner}
              {chatHost}
            </View>
          </ImageBackground>
        ) : (
          <View style={{ flex: 1, backgroundColor: colorss.cardBg }}>
            {messagingRestrictedBanner}
            {chatHost}
          </View>
        );
      })()}
      {/* Word-effect burst — above the thread, below the modals. */}
      <WordEffectOverlay
        emoji={wordEffect.emoji}
        burstId={wordEffect.burstId}
      />
      {forwardingMessage && (
        <ForwardModal message={forwardingMessage} onClose={clearForwarding} />
      )}
      <ThreadMemberSheet
        sender={tappedSender}
        groupId={String(conversation.id)}
        myUserId={user?._id}
        token={token}
        navigation={navigation}
        conversations={conversationsRef.current ?? []}
        onClose={() => setTappedSender(null)}
      />
      <PinSheet
        visible={!!pinTarget}
        chatId={chatId}
        isGroup={!!conversation.isGroup}
        peerName={peerName}
        v1={pinsV1}
        peerUserId={pinsRoute.peerUserId}
        message={pinTarget}
        onClose={() => setPinTarget(null)}
        onPinned={loadPins}
        onManage={() =>
          navigation.navigate('PinnedMessages', pinsRoute)
        }
      />
      <MessageMoreSheet
        visible={!!moreTarget}
        preview={moreTarget?.text ?? ''}
        saved={moreTarget ? isSaved(chatId, moreTarget.messageId) : false}
        onClose={() => setMoreTarget(null)}
        onSave={() => {
          const m = moreTarget;
          setMoreTarget(null);
          if (!m) return;
          if (isSaved(chatId, m.messageId)) {
            unsaveMessage(chatId, m.messageId);
            Toast.info('Removed from Saved');
          } else {
            saveMessage({ chatId, chatName: peerName, messageId: m.messageId, sender: m.senderName || (m.isOwn ? 'You' : peerName), text: m.text, kind: 'text' });
            Toast.success('Saved on this phone');
          }
        }}
        onRemind={() => {
          setRemindTarget(moreTarget);
          setMoreTarget(null);
        }}
        onTranslate={() => {
          setMoreTarget(null);
          Toast.info(translationAvailable() ? 'Translation is not set up for this chat yet.' : TRANSLATION_NOT_AVAILABLE);
        }}
      />
      <ReminderSheet
        visible={!!remindTarget}
        preview={remindTarget?.text ?? ''}
        onClose={() => setRemindTarget(null)}
        onPick={at => {
          const m = remindTarget;
          setRemindTarget(null);
          if (!m) return;
          addReminder({ chatId, chatName: peerName, messageId: m.messageId, preview: m.text.slice(0, 120), remindAt: at });
          Toast.success('Reminder set. Only you see it.');
        }}
      />
      <ShopSheet
        visible={sellerSheetVisible}
        hopenityToken={token}
        onClose={closeSellerSheet}
        onSelectProduct={(url: string) => {
          onSend([{ _id: String(Date.now()), text: url, createdAt: new Date(), user: { _id: user._id } } as ExtendedMessage]);
        }}
      />
    </View>
  );
};


const InboxGate: React.FC<Props> = props => {
  const colorss = useColors();
  const insets = useSafeAreaInsets();
  const { conversations, listLoading, setConversations, reloadConversations, adjustRequestCount } = useChats();
  const gateProfile = useAppSelector(selectHopenityProfile);
  const gateUser = useAppSelector(s => s.auth.giftedChatUser);
  const localId = normalizeChatUserId(gateUser?._id) || normalizeChatUserId(gateProfile?.userId) || 'me';
  const id = props.route.params.conversationId;
  const t = useT();
  const gateToken = useAppSelector(selectAuthToken);
  const gatePage = useAppSelector(selectActivePage);
  // Accepted from this screen. The thread may be open from a seed that never enters
  // the list until the reload lands, so the flag is cleared here too.
  const [acceptedId, setAcceptedId] = useState<string | null>(null);
  const onRequestAccepted = useCallback(() => {
    setAcceptedId(String(id));
    setConversations(prev => prev.map(c => (c.id === id ? { ...c, needsAcceptance: false } : c)));
    // No toast: it would cover the composer. The card leaving and the call buttons say it.
    AccessibilityInfo.announceForAccessibility('Request accepted. You can chat now.');
    void reloadConversations();
  }, [id, setConversations, reloadConversations]);
  const seed = props.route.params.seedConversation;

  /**
   * Resolve the conversation for this screen.
   *
   * A THIRD source was added: the route params themselves. Opening a chat from a
   * notification or a deep link passes only conversationId + displayName, so when
   * the in-memory list had not loaded yet (cold start, or after an identity
   * switch clears it) this screen rendered "Conversation not found" for a chat
   * that exists perfectly well. A params-derived stub lets the thread mount
   * immediately; the real row replaces it as soon as the list arrives.
   */
  // A notification opens a request with no seed, and requests are not in the chat list.
  const [requestRow, setRequestRow] = useState<ConversationSummary | null>(null);
  const known = seed?.id === id || conversations.some(c => c.id === id);
  useEffect(() => {
    if (known || !id || !gateToken || props.route.params.isGroupBooking) return undefined;
    let live = true;
    fetchChatRequests(gateToken, gatePage?.id ? Number(gatePage.id) : undefined)
      .then(({ chats }) => {
        const row = chats.find(c => String(c.id) === String(id));
        if (live && row) setRequestRow(mapChatItemToSummary(row, { _id: localId, name: '' }));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [known, id, gateToken, gatePage?.id, localId, props.route.params.isGroupBooking]);

  const baseConv = useMemo(() => {
    const found = conversations.find(c => c.id === id);
    // v1 and v2 ids collide: a request opened from the folder must not show the other chat.
    const otherChat = !!found && seed?.id === id && !!seed.needsAcceptance && !!found.isV1Chat !== !!seed.isV1Chat;
    if (found && !otherChat) return found;
    if (seed?.id === id) {
      return { ...seed, messages: seed.messages?.length ? seed.messages : [] };
    }
    if (requestRow && requestRow.id === id) return requestRow;
    if (!id) return undefined;
    return {
      id,
      name: props.route.params.displayName ?? '',
      avatarUrl: props.route.params.avatarUrl ?? null,
      isGroup: !!props.route.params.isGroupBooking,
      needsAcceptance: false,
      preview: '',
      time: '',
      unreadCount: 0,
      messages: [],
    } as ConversationSummary;
  }, [
    conversations,
    id,
    seed,
    requestRow,
    props.route.params.displayName,
    props.route.params.avatarUrl,
    props.route.params.isGroupBooking,
  ]);

  const conv = useMemo(
    () => (baseConv && baseConv.needsAcceptance && acceptedId === String(id) ? { ...baseConv, needsAcceptance: false } : baseConv),
    [baseConv, acceptedId, id],
  );

  // Becomes a normal chat at once; the server answer only confirms or undoes it.
  const acceptRequest = useCallback(async () => {
    if (!gateToken || !conv) return;
    const chat = conv;
    const v2 = !chat.isV1Chat;
    setAcceptedId(String(id));
    setConversations(prev => upsertAccepted(prev, chat));
    adjustRequestCount(-1);
    const { ok, gone } = await singleFlight(requestKey(chat.id, v2), () =>
      acceptHopenityChatRequest(chat.id, gateToken, { preferV2: v2 }),
    );
    if (ok) {
      AccessibilityInfo.announceForAccessibility('Request accepted. You can chat now.');
      markHopenityChatRead(chat.id, gateToken, false, v2).catch(() => undefined);
      void reloadConversations();
      return;
    }
    setAcceptedId(null);
    setConversations(prev => revertAccepted(prev, chat));
    if (!gone) {
      adjustRequestCount(1);
      Toast.error(t.request_accept_failed);
      return;
    }
    Toast.error(t.request_gone);
    DeviceEventEmitter.emit(REQUEST_CHANGED_EVENT, { chatId: chat.id, type: 'removed', v1: !v2 });
    void reloadConversations();
    if (props.navigation.canGoBack()) props.navigation.goBack();
  }, [gateToken, conv, id, setConversations, adjustRequestCount, reloadConversations, props.navigation, t]);

  // Answered on another device while this request is open.
  useEffect(() => {
    if (!conv?.needsAcceptance) return undefined;
    const sub = DeviceEventEmitter.addListener(REQUEST_CHANGED_EVENT, (change: RequestChange) => {
      if (!isSameChat(change, conv)) return;
      if (change.type === 'accepted') onRequestAccepted();
      else if (!isLocalRemoval(change.chatId) && props.navigation.isFocused() && props.navigation.canGoBack()) {
        props.navigation.goBack();
      }
    });
    return () => sub.remove();
  }, [conv, onRequestAccepted, props.navigation]);

  // The intro card used to claim "You're friends on Hopenity" for anyone with a
  // peer id — including strangers you'd only sent a message request to.
  const [friendStatus, setFriendStatus] = useState<string | null>(null);
  useEffect(() => {
    const peer = conv?.isGroup ? null : conv?.peerUserId;
    setFriendStatus(null);
    if (!peer || !gateToken) return undefined;
    let cancelled = false;
    fetchFriendshipStatus(peer, gateToken).then(st => {
      if (!cancelled) setFriendStatus(st);
    });
    return () => {
      cancelled = true;
    };
  }, [conv?.peerUserId, conv?.isGroup, gateToken]);

  const threadIntroPeer = useMemo(() => {
    const name = props.route.params.displayName?.trim() || conv?.name || '';
    const avatarUrl = props.route.params.avatarUrl ?? conv?.avatarUrl ?? null;

    // Groups: show member count instead of friendship status
    if (conv?.isGroup) {
      const count = conv?.groupMemberCount;
      return {
        name,
        avatarUrl,
        subtitle: count ? `${count} people in this group` : 'Group chat',
        prompt: 'Say hello to the group!',
      };
    }

    // 1-to-1: subtitle depends on relationship
    let subtitle: string;
    if (conv?.needsAcceptance) {
      subtitle = 'Wants to connect with you on Hopenity';
    } else if (friendStatus === 'ACCEPTED') {
      subtitle = "You're friends on Hopenity";
    } else if (conv?.isSentRequest) {
      subtitle = 'Message request sent';
    } else {
      subtitle = 'Hopenity user';
    }
    const prompt =
      friendStatus === 'ACCEPTED' ? undefined : `Say hi to ${name.split(/\s+/)[0] || name}.`;
    return { name, avatarUrl, subtitle, prompt };
  }, [
    friendStatus,
    conv?.isSentRequest,
    conv?.avatarUrl,
    conv?.groupMemberCount,
    conv?.isGroup,
    conv?.name,
    conv?.needsAcceptance,
    props.route.params.avatarUrl,
    props.route.params.displayName,
  ]);

  // The list context changes for any chat; this element only changes with what
  // the thread actually shows, so React skips the whole thread otherwise.
  const thread = useMemo(
    () =>
      conv ? (
        <InboxProvider
          key={conv.id}
          conversationId={conv.id}
          seedMessages={conv.messages}
          threadIntroPeer={threadIntroPeer}
          peerUserId={conv.peerUserId ?? null}
          peerAvatarUrl={props.route.params.avatarUrl ?? conv.avatarUrl ?? null}
          peerName={conv.name}
          isGroup={!!conv.isGroup}
          isV1Chat={!!conv.isV1Chat}
          remoteReactionPalette={conv.remoteReactionPalette ?? null}
          needsAcceptance={!!conv.needsAcceptance}
          onRequestAccepted={onRequestAccepted}
        >
          <InboxScreenInner {...props} conversation={conv} onAcceptRequest={acceptRequest} />
        </InboxProvider>
      ) : null,
    [conv, threadIntroPeer, onRequestAccepted, acceptRequest, props],
  );

  // A locked chat opens through the unlock screen; it then returns here.
  // A stub built from a notification doesn't know v1 from v2: then both locks apply.
  const lockKey = conv ? lockKeyOf(conv) : String(id);
  const lockedOut = isChatLocked(lockKey) && !isChatUnlocked(lockKey);
  useEffect(() => {
    if (!lockedOut) return;
    props.navigation.replace('ChatUnlock', {
      chatId: lockKey,
      chatName: props.route.params.displayName ?? conv?.name ?? '',
      avatarUrl: props.route.params.avatarUrl ?? conv?.avatarUrl ?? undefined,
      next: { route: 'Inbox', params: props.route.params },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockedOut, lockKey]);

  // Bail-out AFTER every hook. This used to sit above `useMemo`, so the hook
  // count changed between the "not found" and "found" renders — React's
  // "rendered fewer hooks than expected" error, which unmounts the tree and
  // leaves a black screen. Never early-return before hooks.
  if (lockedOut) {
    return <View style={{ flex: 1, backgroundColor: colorss.background }} />;
  }

  if (!conv) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        <Text style={{ color: colorss.textSecondary }}>
          {listLoading ? 'Loading…' : 'Conversation not found.'}
        </Text>
      </View>
    );
  }

  return thread;
};

const InboxScreen: React.FC<Props> = p => <InboxGate {...p} />;

export default React.memo(InboxScreen);

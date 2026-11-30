import React, { useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  Archive,
  Ban,
  Bell,
  BellOff,
  CircleCheck,
  Clock,
  Flag,
  XCircle,
  LogOut,
  LucidePin,
  MessageSquareOff,
  MessageSquare,
  PinOff,
  Tag,
  Trash,
  Unlock,
  UserPlus,
} from 'lucide-react-native';
import Animated from 'react-native-reanimated';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useColors } from '../hooks/useColors';
import { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import {
  patchConversationArchive,
  patchConversationMute,
  patchConversationPin,
} from '../services/userSettingsService';
import { deleteConversationForMe, fetchHopenityChatDirectory } from '../services/chatService';
import PromptModal from '../components/PromptModal';
import {
  closeBooking,
  reportBooking,
  requestBookingCancellation,
  toggleBookingMessaging,
} from '../services/premiumCallService';
import { leaveGroup } from '../services/groupService';
import { useChats } from '../context/ChatsContext';
import {
  getPinnedConversationIds,
  setPinnedConversation,
  setMutedConversation,
} from '../services/chatPrefs';
import {
  addArchivedConversation,
  addHiddenConversation,
  clearThreadMessagesCache,
  writeChatDirectoryCache,
} from '../services/offlineCache';
import { useAppSelector as useSel } from '../hooks/redux';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { reportUserFlow } from '../services/reportAbuse';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'ConversationAction'>;

const ConversationActionScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const styles = useMemo(() => StyleSheet.create({
    sheet: {
      backgroundColor: colorss.cardBg, paddingVertical: 20,
      borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingBottom: 36,
    },
    handle: { width: 80, height: 4, backgroundColor: colorss.border, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
    chatName: { fontSize: 14, fontWeight: '600', color: colorss.textSecondary, textAlign: 'center', marginBottom: 8, paddingHorizontal: 20 },
    body: { gap: 4, paddingHorizontal: 20 },
    row: {
      flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colorss.border,
    },
    label: { color: colorss.textPrimary, fontSize: 16, fontWeight: '500' },
    labelDanger: { color: colorss.error },
  }), [colorss]);

  const {
    conversationId,
    conversationName,
    isGroup,
    isV1Chat,
    isMuted: initialMuted = false,
    isPinned: initialPinned = false,
    bookingId,
    messagingEnabled: initialMessagingEnabled = true,
    isBookingCallee = false,
    bookingStatus,
    bookingCancelStatus,
  } = route.params;

  const token = useAppSelector(selectAuthToken);
  const profile = useSel(selectHopenityProfile);
  const { conversations, setConversations } = useChats();
  const [busy, setBusy] = useState<string | null>(null);
  // Seeded from the live booking so an already-ended booking never offers
  // "End this booking" again — local state alone reset on every mount.
  const [bookingClosed, setBookingClosed] = useState(
    bookingStatus === 'CLOSED' || bookingStatus === 'CANCELLED',
  );
  const cancelPending = bookingCancelStatus === 'REQUESTED';
  const [prompt, setPrompt] = useState<'cancel' | 'report' | null>(null);
  const [muted, setMuted] = useState(initialMuted);
  const [pinned, setPinned] = useState(initialPinned);
  const [messagingEnabled, setMessagingEnabled] = useState(initialMessagingEnabled);

  // Groups and v2-native DMs (no conversationKey) must block via the v2 endpoint —
  // mirrors the useV2Messages selection used for sending messages.
  const useV2Block = !!isGroup || !isV1Chat;

  const [isBlocked, setIsBlocked] = useState(false);
  useEffect(() => {
    if (!token || isGroup) return;
    let cancelled = false;
    fetchHopenityChatDirectory(token, { status: 'blocked', limit: 100 })
      .then(dir => {
        if (!cancelled) {
          setIsBlocked(dir.chats.some(c => String(c.id) === String(conversationId)));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token, conversationId, isGroup]);

  const removeConversationLocally = () => {
    // Add to persistent hidden list so it never re-appears from cache or server reload.
    addHiddenConversation(
      conversationId,
      conversations.find(c => c.id === conversationId)?.sortAt ?? null,
    );
    setConversations(prev => {
      const next = prev.filter(c => c.id !== conversationId);
      const uid = String(profile?.userId ?? '');
      if (uid && uid !== 'me') {
        writeChatDirectoryCache(uid, next);
      }
      return next;
    });
  };

  const handlePin = () => {
    const next = !pinned;
    // Optimistic local update — persist to MMKV immediately and reorder the inbox.
    setPinnedConversation(conversationId, next);
    setPinned(next);
    setConversations(prev => {
      const updated = prev.map(c =>
        c.id === conversationId ? { ...c, pinned: next } : c,
      );
      // Re-sort: pinned first, then unpinned in original order.
      return [
        ...updated.filter(c => c.pinned),
        ...updated.filter(c => !c.pinned),
      ];
    });
    // Fire server update best-effort (endpoint may not be live yet).
    if (token) {
      patchConversationPin(conversationId, next, token).catch(() => {});
    }
  };

  const handleMute = async () => {
    if (!token) return;
    setBusy('mute');
    const next = !muted;
    // Persist locally first so the state survives navigation.
    setMutedConversation(conversationId, next);
    setMuted(next);
    setConversations(prev =>
      prev.map(c => c.id === conversationId ? { ...c, isMuted: next } : c),
    );
    const ok = await patchConversationMute(conversationId, next, token);
    setBusy(null);
    if (!ok) {
      // Rollback on failure
      setMutedConversation(conversationId, !next);
      setMuted(!next);
      setConversations(prev =>
        prev.map(c => c.id === conversationId ? { ...c, isMuted: !next } : c),
      );
      Alert.alert('Error', 'Could not update mute. Try again.');
    }
  };

  const handleArchive = () => {
    if (!token) return;
    Alert.alert('Archive chat', `Archive your conversation with ${conversationName}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive',
        onPress: () => {
          // Snapshot the row so the Archive screen can render it without a
          // network round-trip, and so unarchiving can restore it exactly.
          const existing = conversations.find(c => c.id === conversationId);
          if (existing) addArchivedConversation(existing);
          // Optimistic: hide immediately, fire API best-effort.
          removeConversationLocally();
          patchConversationArchive(conversationId, true, token).catch(() => {});
          navigation.navigate('BottomTab', { screen: 'Home' });
        },
      },
    ]);
  };

  const handleAddMembers = () => {
    navigation.navigate('AddGroupMembers', {
      groupId: conversationId,
      conversationId,
      existingMemberIds: [],
    });
  };

  const handleLeave = () => {
    if (!token) return;
    Alert.alert('Leave group', `Leave "${conversationName}"? You won't be able to receive messages from this group.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          setBusy('leave');
          const ok = await leaveGroup(conversationId, token);
          setBusy(null);
          if (ok) {
            removeConversationLocally();
            navigation.navigate('BottomTab', { screen: 'Home' });
          } else {
            Alert.alert('Error', 'Could not leave the group. Try again.');
          }
        },
      },
    ]);
  };

  const handleToggleMessaging = async () => {
    if (!token || !bookingId) return;
    setBusy('messaging');
    const next = !messagingEnabled;
    const ok = await toggleBookingMessaging(bookingId, next, token);
    setBusy(null);
    if (ok) {
      setMessagingEnabled(next);
    } else {
      Alert.alert('Error', 'Could not update messaging settings. Try again.');
    }
  };

  /**
   * End the booking. This is not a cancellation — no money moves. The thread
   * becomes read-only history and the booking leaves the active list.
   */
  const handleCloseBooking = () => {
    if (!token || !bookingId) return;
    Alert.alert(
      'End this booking?',
      'The conversation becomes read-only history and the booking is no longer active. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End booking',
          style: 'destructive',
          onPress: async () => {
            setBusy('close');
            const res = await closeBooking(bookingId, token);
            setBusy(null);
            if (res.ok) {
              setBookingClosed(true);
              Alert.alert('Booking ended', 'This chat is now read-only history.');
              navigation.goBack();
            } else {
              Alert.alert('Error', res.message ?? 'Could not end the booking.');
            }
          },
        },
      ],
    );
  };

  /** Ask an admin to cancel and refund. Full amount is returned on approval. */
  const handleRequestCancellation = () => {
    if (!token || !bookingId) return;
    setPrompt('cancel');
  };

  const handleReportBooking = () => {
    if (!token || !bookingId) return;
    setPrompt('report');
  };

  const submitPrompt = async (value: string) => {
    if (!token || !bookingId || !prompt) return;
    setBusy(prompt);
    const res =
      prompt === 'cancel'
        ? await requestBookingCancellation(bookingId, value, token)
        : await reportBooking(bookingId, { reason: value }, token);
    setBusy(null);
    setPrompt(null);

    const fallback =
      prompt === 'cancel'
        ? 'An admin will review your cancellation request.'
        : 'Thanks — an admin will look into this.';
    Alert.alert(
      res.ok ? (prompt === 'cancel' ? 'Request sent' : 'Report submitted') : 'Error',
      res.message ?? (res.ok ? fallback : 'Something went wrong. Please try again.'),
    );
  };

  const handleBlock = () => {
    navigation.navigate('BlockedUser', {
      chatId: conversationId,
      peerName: conversationName,
      isBlocked,
      useV2: useV2Block,
    });
  };

  const handleDelete = () => {
    if (!token) return;
    Alert.alert(
      'Delete chat',
      `Delete your conversation with ${conversationName}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            removeConversationLocally();
            clearThreadMessagesCache(conversationId);
            deleteConversationForMe(conversationId, token, useV2Block).catch(() => {});
            navigation.navigate('BottomTab', { screen: 'Home' });
          },
        },
      ],
    );
  };

  type Action = {
    id: string;
    title: string;
    icon: React.ReactNode;
    onPress: () => void;
    destructive?: boolean;
    show?: boolean;
  };

  const actions: Action[] = [
    {
      id: 'pin',
      title: pinned ? 'Unpin chat' : 'Pin chat',
      icon: busy === 'pin'
        ? <ActivityIndicator size="small" color={colorss.primary} />
        : pinned
        ? <PinOff size={22} color={colorss.primary} />
        : <LucidePin size={22} color={colorss.primary} />,
      onPress: handlePin,
    },
    {
      id: 'archive',
      title: 'Archive',
      icon: busy === 'archive'
        ? <ActivityIndicator size="small" color={colorss.primary} />
        : <Archive size={22} color={colorss.primary} />,
      onPress: handleArchive,
    },
    {
      id: 'mute',
      title: muted ? 'Unmute' : 'Mute',
      icon: busy === 'mute'
        ? <ActivityIndicator size="small" color={colorss.primary} />
        : muted
        ? <Bell size={22} color={colorss.primary} />
        : <BellOff size={22} color={colorss.primary} />,
      onPress: handleMute,
    },
    {
      id: 'nicknames',
      title: 'Nicknames',
      icon: <Tag size={22} color={colorss.primary} />,
      onPress: () => navigation.navigate('Nicknames', { conversationId }),
      show: !isGroup,
    },
    {
      id: 'add-members',
      title: 'Add members',
      icon: <UserPlus size={22} color={colorss.primary} />,
      onPress: handleAddMembers,
      show: !!isGroup,
    },
    {
      id: 'leave',
      title: 'Leave group',
      icon: busy === 'leave'
        ? <ActivityIndicator size="small" color={colorss.error} />
        : <LogOut size={22} color={colorss.error} />,
      onPress: handleLeave,
      destructive: true,
      show: !!isGroup,
    },
    {
      id: 'messaging',
      title: messagingEnabled ? 'Disable messaging' : 'Enable messaging',
      icon: busy === 'messaging'
        ? <ActivityIndicator size="small" color={colorss.primary} />
        : messagingEnabled
          ? <MessageSquareOff size={22} color={colorss.primary} />
          : <MessageSquare size={22} color={colorss.primary} />,
      onPress: handleToggleMessaging,
      show: !!bookingId && isBookingCallee && !bookingClosed,
    },
    {
      id: 'close-booking',
      title: 'End this booking',
      icon: busy === 'close'
        ? <ActivityIndicator size="small" color={colorss.error} />
        : <CircleCheck size={22} color={colorss.error} />,
      onPress: handleCloseBooking,
      destructive: true,
      show: !!bookingId && !bookingClosed,
    },
    {
      id: 'cancel-pending',
      title: 'Cancellation requested — awaiting admin review',
      icon: <Clock size={22} color={colorss.textSecondary} />,
      onPress: () => {},
      show: !!bookingId && cancelPending,
    },
    {
      id: 'cancel-booking',
      title: 'Request cancellation',
      icon: busy === 'cancel'
        ? <ActivityIndicator size="small" color={colorss.primary} />
        : <XCircle size={22} color={colorss.primary} />,
      onPress: handleRequestCancellation,
      show: !!bookingId && !bookingClosed && !cancelPending,
    },
    {
      id: 'report-booking',
      title: 'Report this booking',
      icon: busy === 'report'
        ? <ActivityIndicator size="small" color={colorss.primary} />
        : <Flag size={22} color={colorss.primary} />,
      onPress: handleReportBooking,
      show: !!bookingId,
    },
    {
      id: 'report-user',
      title: `Report ${conversationName}`,
      icon: <Flag size={22} color={colorss.error} />,
      onPress: () => {
        const peer = conversations.find(c => String(c.id) === String(conversationId));
        reportUserFlow({
          token,
          userId: route.params.peerUserId ?? peer?.peerUserId ?? null,
          name: conversationName,
          chatId: conversationId,
          useV2: useV2Block,
          onBlocked: () => setIsBlocked(true),
        });
      },
      destructive: true,
      show: !isGroup,
    },
    {
      id: 'block',
      title: isBlocked ? `Unblock ${conversationName}` : `Block ${conversationName}`,
      icon: isBlocked
        ? <Unlock size={22} color={colorss.error} />
        : <Ban size={22} color={colorss.error} />,
      onPress: handleBlock,
      destructive: true,
      show: !isGroup,
    },
    {
      id: 'delete',
      title: 'Delete chat',
      icon: busy === 'delete'
        ? <ActivityIndicator size="small" color={colorss.error} />
        : <Trash size={22} color={colorss.error} />,
      onPress: handleDelete,
      destructive: true,
    },
  ].filter(a => a.show !== false);

  return (
    <Animated.View style={styles.sheet}>
      <PromptModal
        visible={prompt !== null}
        title={prompt === 'cancel' ? 'Request cancellation' : 'Report this booking'}
        message={
          prompt === 'cancel'
            ? 'An admin will review this. If approved, the full amount is refunded to the person who booked.'
            : 'Tell us what went wrong. An admin will review the booking.'
        }
        placeholder={prompt === 'cancel' ? 'Reason (optional)' : 'What went wrong?'}
        submitLabel={prompt === 'cancel' ? 'Send request' : 'Submit'}
        requireText={prompt === 'report'}
        submitting={busy === prompt}
        onCancel={() => setPrompt(null)}
        onSubmit={submitPrompt}
      />
      <View style={styles.handle} />
      <Text style={styles.chatName} numberOfLines={1}>{conversationName}</Text>
      <View style={styles.body}>
        {actions.map(action => (
          <TouchableOpacity
            key={action.id}
            style={styles.row}
            onPress={action.onPress}
            disabled={busy !== null}
            activeOpacity={0.7}
          >
            {action.icon}
            <Text style={[styles.label, action.destructive && styles.labelDanger]}>
              {action.title}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </Animated.View>
  );
};

export default ConversationActionScreen;


import { isBookingOver } from '../services/bookingChat';
import { startCall } from '../services/startCall';
import { useT } from '../hooks/useT';
import { chatEncryption } from '../services/e2ee/sealForChat';
import { shouldEncryptOutgoingMessages } from '../services/chatPrefs';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  ScrollView,
} from 'react-native';
import {
  Archive,
  ArrowDownToLine,
  MessageCircleWarning,
  ShieldCheck,
  Type as TypeIcon,
  ThumbsUp,
  Users,
  AtSign,
  Ban,
  Bell,
  BellOff,
  CircleCheck,
  Clock,
  EyeOff,
  Flag,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  Search,
  MessageSquare,
  MessageSquareOff,
  Palette,
  Phone,
  Pin,
  PinOff,
  Smile,
  Timer,
  Trash,
  Unlock,
  User,
  UserPlus,
  Video,
  XCircle,
} from 'lucide-react-native';
import { Avatar, Group, NavHeader, Row, SectionLabel } from '../ui';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useColors } from '../hooks/useColors';
import { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import VerifiedBadge from '../components/VerifiedBadge';
import { useChatActions } from '../components/home/useChatActions';
import { blockHopeChatUser, fetchHopenityChatDirectory } from '../services/chatService';
import PromptModal from '../components/PromptModal';
import QuickActions, { type QuickAction } from '../components/chatinfo/QuickActions';
import { formatLastSeenLine } from '../utils/formatLastSeen';
import BlockReportSheet from '../components/chatinfo/BlockReportSheet';
import {
  closeBooking,
  reportBooking,
  requestBookingCancellation,
  toggleBookingMessaging,
} from '../services/premiumCallService';
import { useChats } from '../context/ChatsContext';
import { readThreadMessagesCache } from '../services/offlineCache';
import { openHopenityPage, openHopenityProfile } from '../services/hopenityLinking';
import { resolvePeerHopenityId } from '../utils/peerProfile';
import { useAppSelector as useSel } from '../hooks/redux';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { sendReport } from '../services/reportAbuse';
import ReportSheet from '../components/chatinfo/ReportSheet';
import { buildReportMessages } from '../services/reportTranscript';
import { effectiveTimer, timerKey } from '../services/disappearing';
import { legacyDisappearingTimer } from '../services/chatPrefs';
import ReadReceiptsRow from '../components/chatinfo/ReadReceiptsRow';
import { Toast } from '../components/Toast';

import { Dialog } from '../components/AppDialog';
import { isChatHidden, isChatLocked, lockKeyOf, unhideChat, usePrivacyVersion } from '../services/v2/chatLock';
type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'ConversationAction'>;

const ConversationActionScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const t = useT();
  const styles = useMemo(() => StyleSheet.create({
    sheet: { flex: 1, backgroundColor: colorss.background },
    name: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: colorss.textPrimary, flexShrink: 1 },
    nameRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
    sub: { fontSize: 14, color: colorss.textSecondary, marginTop: 2 },
    online: { color: colorss.success, fontWeight: '600' },
    header: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 4 },
    note: { textAlign: 'center', paddingHorizontal: 24, fontSize: 12.5, color: colorss.textTertiary, marginTop: 4 },
    dangerGap: { height: 22 },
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
  const { conversations } = useChats();
  usePrivacyVersion();
  const [busy, setBusy] = useState<string | null>(null);
  // Seeded from the live booking so an already-ended booking never offers
  // "End this booking" again — local state alone reset on every mount.
  const [bookingClosed, setBookingClosed] = useState(
    bookingStatus === 'CLOSED' || bookingStatus === 'CANCELLED',
  );
  const cancelPending = bookingCancelStatus === 'REQUESTED';
  const [prompt, setPrompt] = useState<'cancel' | 'report' | null>(null);
  const [blockSheet, setBlockSheet] = useState(false);
  const [reportSheet, setReportSheet] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [muted, setMuted] = useState(initialMuted);
  const [pinned, setPinned] = useState(initialPinned);
  const [messagingEnabled, setMessagingEnabled] = useState(initialMessagingEnabled);

  // Groups and v2-native DMs (no conversationKey) must block via the v2 endpoint —
  // mirrors the useV2Messages selection used for sending messages.
  const useV2Block = !!isGroup || !isV1Chat;
  const lockKey = lockKeyOf({ id: conversationId, isGroup: !!isGroup, isV1Chat });

  const [isBlocked, setIsBlocked] = useState(false);
  useEffect(() => {
    if (!token || isGroup) return;
    let cancelled = false;
    fetchHopenityChatDirectory(token, { status: 'blocked', limit: 100 })
      .then(dir => {
        if (!cancelled) {
          const other = bookingId ? String(route.params.peerUserId ?? '') : '';
          setIsBlocked(dir.chats.some(c => String(c.id) === String(conversationId) || (!!other && (c.userAId === other || c.userBId === other))));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token, conversationId, isGroup, bookingId, route.params.peerUserId]);

  const act = useChatActions();
  const chatRef = { id: conversationId, isGroup, isV1Chat };

  const handlePin = () => {
    const next = !pinned;
    setPinned(next);
    void act.pin(chatRef, next).then(ok => {
      if (ok) return;
      setPinned(!next);
      Toast.error(next ? 'Could not pin this chat. Try again.' : 'Could not unpin this chat. Try again.');
    });
  };

  const handleMute = async () => {
    setBusy('mute');
    const next = !muted;
    setMuted(next);
    const ok = await act.mute(chatRef, next);
    setBusy(null);
    if (ok) return;
    setMuted(!next);
    Toast.error(next ? 'Could not mute this chat. Try again.' : 'Could not unmute this chat. Try again.');
  };

  const handleArchive = () => {
    if (!token) return;
    Dialog.alert('Archive chat', `Archive your conversation with ${conversationName}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive',
        onPress: () => {
          void act.archive(chatRef).then(ok => {
            if (!ok) Toast.error('Could not archive this chat. It is back in your list.');
          });
          navigation.popTo('BottomTab', { screen: 'Home' });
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
    Dialog.alert('Leave group', `Leave "${conversationName}"? You won't be able to receive messages from this group.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          setBusy('leave');
          const ok = await act.leave(chatRef);
          setBusy(null);
          if (ok) {
            navigation.popTo('BottomTab', { screen: 'Home' });
          } else {
            Dialog.alert('Error', 'Could not leave the group. Try again.');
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
      Dialog.alert('Error', 'Could not update messaging settings. Try again.');
    }
  };

  /**
   * End the booking. This is not a cancellation — no money moves. The thread
   * becomes read-only history and the booking leaves the active list.
   */
  const handleCloseBooking = () => {
    if (!token || !bookingId) return;
    Dialog.alert(
      'End this booking?',
      'This booking chat becomes history you can only read. Your ordinary chat with them stays as it is. This cannot be undone.',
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
              Dialog.alert('Booking ended', 'This booking chat is now history. Your ordinary chat is not affected.');
              navigation.goBack();
            } else {
              Dialog.alert('Error', res.message ?? 'Could not end the booking.');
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
    Dialog.alert(
      res.ok ? (prompt === 'cancel' ? 'Request sent' : 'Report submitted') : 'Error',
      res.message ?? (res.ok ? fallback : 'Something went wrong. Please try again.'),
    );
  };

  // The thread's cached page, already decrypted; read when the sheet opens.
  const reportMessages = useMemo(
    () =>
      reportSheet
        ? buildReportMessages(readThreadMessagesCache(conversationId) ?? [], {
            timer: effectiveTimer(timerKey(conversationId, !!isGroup || !isV1Chat), legacyDisappearingTimer(conversationId)),
            fallbackName: conversationName,
          })
        : [],
    [reportSheet, conversationId, conversationName],
  );

  const submitReport = async (reason: string, alsoBlock: boolean, includeMessages: boolean) => {
    if (!token || !peerUserId) {
      Toast.error('Could not send the report. Try again in a moment.');
      return;
    }
    setReporting(true);
    const ok = await sendReport(
      token,
      String(peerUserId),
      reason,
      `HopeChat chat ${conversationId}`,
      includeMessages ? reportMessages : undefined,
    );
    if (!ok) {
      setReporting(false);
      Toast.error('Could not send the report. Check your connection and try again.');
      return;
    }
    let blockFailed = false;
    if (alsoBlock) {
      const blocked = await blockHopeChatUser(conversationId, token, useV2Block).catch(() => false);
      if (blocked) setIsBlocked(true);
      else blockFailed = true;
    }
    setReporting(false);
    setReportSheet(false);
    Toast.success(blockFailed ? 'Report sent. We could not block them, try Block.' : 'Report sent to HopeChat for review.');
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
    Dialog.alert(
      'Delete chat',
      isGroup ? 'It leaves your inbox and you cannot get it back. You stay in the group.' : `It leaves your inbox and you cannot get it back. ${conversationName} keeps their copy.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void act.remove(chatRef).then(ok => {
              if (!ok) Toast.error('Could not delete this chat. It is back in your list.');
            });
            navigation.popTo('BottomTab', { screen: 'Home' });
          },
        },
      ],
    );
  };

  const peer = conversations.find(c => String(c.id) === String(conversationId));
  const peerUserId = route.params.peerUserId ?? peer?.peerUserId ?? undefined;
  const avatarUrl = peer?.avatarUrl ?? route.params.avatarUrl ?? null;
  const verified = !isGroup && !!peer?.peerIsVerified;

  // "Profile" and the avatar/name go straight to Hopenity.
  const openPeerProfile = () => {
    if (peer?.peerPageId) {
      openHopenityPage(peer.peerPageId).catch(() => {});
      return;
    }
    const id = resolvePeerHopenityId(peerUserId, readThreadMessagesCache(conversationId) ?? [], profile?.userId);
    if (!id) {
      Toast.show("Can't open this profile right now", 'error');
      return;
    }
    openHopenityProfile(id).catch(() => {});
  };

  const tile = (Icon: React.ComponentType<any>, _bg: string) => <Icon size={18} color="#fff" />;
  const run = (id: string, fn: () => void) => () => { if (busy === null) fn(); };

  const call = (kind: 'audio' | 'video') => () => {
    if (isBlocked) return void Toast.info("You can't call this user — you've blocked them.");
    if (bookingId && !isBookingCallee) {
      return void Toast.info("You can't call directly. The expert will call you at the scheduled time.");
    }
    void startCall({
      navigate: (s, params) => (navigation as any).navigate(s, params),
      kind, token, conversationId: String(conversationId), displayName: conversationName ?? '', avatarUrl, peerUserId,
      localUserId: profile?.userId, isGroup: !!isGroup,
    });
  };

  const openProfile = () => {
    if (isGroup) navigation.navigate('GroupInfo', { groupId: conversationId, conversationId });
    else openPeerProfile();
  };

  // Presence is the peer's chat-list state; hidden once they are blocked.
  const [encryption, setEncryption] = useState('');
  useEffect(() => {
    let alive = true;
    if (!token || !profile?.userId || !shouldEncryptOutgoingMessages()) return;
    chatEncryption({ token, chatId: String(conversationId), isGroup: !!isGroup, localUserId: String(profile.userId), peerUserId })
      .then(state => {
        if (!alive) return;
        setEncryption(
          state === null ? ''
            : state === 'all' ? 'Messages and files are end-to-end encrypted'
              : state === 'messages' ? 'Messages are end-to-end encrypted'
                : state === 'mixed' ? `Not end-to-end encrypted yet: ${conversationName || 'the other person'} also has an older HopeChat on another phone`
                : isGroup ? 'Not end-to-end encrypted yet: everyone needs the latest HopeChat'
                  : `Not end-to-end encrypted yet: ${conversationName || 'the other person'} needs the latest HopeChat`,
        );
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [token, profile?.userId, conversationId, isGroup, peerUserId, conversationName]);

  const online = !isGroup && !isBlocked && peer?.isOnline === true;
  const memberCount = peer?.groupMemberCount;
  const status = isGroup
    ? memberCount ? `Group · ${memberCount} member${memberCount !== 1 ? 's' : ''}` : 'Group'
    : online ? 'Online' : isBlocked ? '' : formatLastSeenLine(peer?.lastSeenAt);

  const quick: QuickAction[] = [
    // A page can't be called, only the people in their own chats.
    ...(peer?.peerPageId ? [] : [
      { id: 'audio', label: 'Audio', icon: <Phone size={22} color={colorss.primary} />, onPress: call('audio') },
      { id: 'video', label: 'Video', icon: <Video size={22} color={colorss.primary} />, onPress: call('video') },
    ]),
    { id: 'mute', label: muted ? 'Unmute' : 'Mute', icon: muted ? <Bell size={22} color={colorss.primary} /> : <BellOff size={22} color={colorss.primary} />, onPress: run('mute', handleMute) },
    { id: 'search', label: 'Search', icon: <Search size={22} color={colorss.primary} />, onPress: () => navigation.navigate('ChatSearch', { chatId: String(conversationId), chatName: conversationName }) },
  ];

  return (
    <View style={styles.sheet}>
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
      <BlockReportSheet
        visible={blockSheet}
        name={conversationName}
        isBlocked={isBlocked}
        onClose={() => setBlockSheet(false)}
        onBlock={() => {
          setBlockSheet(false);
          handleBlock();
        }}
        onReport={() => {
          setBlockSheet(false);
          setReportSheet(true);
        }}
      />
      <ReportSheet
        visible={reportSheet}
        name={conversationName}
        canBlock={!isBlocked}
        messageCount={reportMessages.length}
        submitting={reporting}
        onClose={() => { if (!reporting) setReportSheet(false); }}
        onSubmit={submitReport}
      />
      <NavHeader title="" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 36 }} showsVerticalScrollIndicator={false}>
        <Pressable
          style={styles.header}
          onPress={openProfile}
          accessibilityRole="button"
          accessibilityLabel={[conversationName, verified && 'verified', status, isGroup ? 'Open group info' : 'Open profile'].filter(Boolean).join(', ')}
        >
          <Avatar uri={avatarUrl} name={conversationName} size={108} online={online} />
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>{conversationName}</Text>
            {verified ? <VerifiedBadge size={20} /> : null}
          </View>
          {status ? <Text style={[styles.sub, online && styles.online]}>{status}</Text> : null}
          {/* Says end-to-end only when messages and files here really are. */}
          {encryption ? <Text style={styles.note}>{encryption}</Text> : null}
        </Pressable>
        <QuickActions items={quick} />

        <SectionLabel>Customise</SectionLabel>
        <Group>
          <Row first icon={tile(Palette, '')} iconBg={colorss.primary} title="Theme" onPress={() => navigation.navigate('Theme', { conversationId })} />
          <Row icon={tile(Smile, '')} iconBg={colorss.warning} title={t.we_all_chats} subtitle={t.we_all_chats_sub} onPress={() => navigation.navigate('WordEffects')} />
          {!isGroup ? <Row icon={tile(ThumbsUp, '')} iconBg="#FFC83D" title="Quick Reaction" onPress={() => navigation.navigate('Reactions', { conversationId })} /> : null}
          {!isGroup ? <Row icon={tile(AtSign, '')} iconBg="#7C5CFF" title="Nicknames" onPress={() => navigation.navigate('Nicknames', { conversationId })} /> : null}
          {isGroup ? <Row icon={tile(UserPlus, '')} iconBg="#7C5CFF" title="Add Members" onPress={handleAddMembers} /> : null}
        </Group>

        <SectionLabel>In This Chat</SectionLabel>
        <Group>
          <Row first icon={tile(isGroup ? Users : User, '')} iconBg={colorss.primary} title={isGroup ? 'Members and Group Info' : 'View Profile'} onPress={openProfile} />
          <Row icon={tile(ImageIcon, '')} iconBg={colorss.success} title="Photos, Files and Links" onPress={() => navigation.navigate('MediaTab', { screen: 'Media' })} />
          <Row icon={tile(Pin, '')} iconBg="#0A84FF" title="Pinned Messages" onPress={() => navigation.navigate('PinnedMessages', { chatId: String(conversationId), kind: isGroup ? 'GROUP' : 'DM', canUnpin: true, isV1Chat: !isGroup && !!isV1Chat, peerUserId: peerUserId ? String(peerUserId) : undefined })} />
          {!isGroup ? <Row icon={tile(Users, '')} iconBg="#0A84FF" title={`Create Group With ${conversationName.split(' ')[0]}`} onPress={() => (peerUserId ? navigation.navigate('GroupSetup', { selectedUserIds: [peerUserId], selectedNames: [conversationName] }) : navigation.navigate('NewGroup'))} /> : null}
          <Row icon={tile(ArrowDownToLine, '')} iconBg={colorss.success} title="Auto-save Photos" onPress={() => navigation.navigate('AutoSavePhotos')} />
          <Row icon={pinned ? tile(PinOff, '') : tile(Pin, '')} iconBg="#8E8E99" title={pinned ? 'Unpin Chat' : 'Pin Chat'} onPress={run('pin', handlePin)} />
          <Row icon={tile(Archive, '')} iconBg="#8E8E99" title="Archive" onPress={run('archive', handleArchive)} />
        </Group>

        {bookingId ? (
          <>
            <SectionLabel>Booking</SectionLabel>
            <Group>
              {isBookingCallee && !bookingClosed && !isBookingOver(bookingStatus) ? (
                <Row first icon={messagingEnabled ? tile(MessageSquareOff, '') : tile(MessageSquare, '')} iconBg={colorss.primary}
                  title={messagingEnabled ? 'Disable Messaging' : 'Enable Messaging'} onPress={run('messaging', handleToggleMessaging)} />
              ) : null}
              {cancelPending && !bookingClosed ? (
                <Row icon={tile(Clock, '')} iconBg="#8E8E99" title="Cancellation Requested" subtitle="Awaiting admin review" />
              ) : null}
              {!bookingClosed && !cancelPending ? (
                <Row icon={tile(XCircle, '')} iconBg={colorss.primary} title="Request Cancellation" onPress={run('cancel', handleRequestCancellation)} />
              ) : null}
              <Row icon={tile(Flag, '')} iconBg={colorss.primary} title="Report This Booking" onPress={run('report', handleReportBooking)} />
              {!bookingClosed ? (
                <Row icon={tile(CircleCheck, '')} iconBg={colorss.error} title="End This Booking" destructive onPress={run('close', handleCloseBooking)} />
              ) : null}
            </Group>
          </>
        ) : null}

        <SectionLabel>Privacy & Safety</SectionLabel>
        <Group>
          <Row first icon={tile(Lock, '')} iconBg="#1FB37A" title="Lock Chat" onPress={() => isChatLocked(lockKey) ? navigation.navigate('ChatLockSettings', { chatId: lockKey, chatName: conversationName }) : navigation.navigate('ChatLockIntro', { chatId: lockKey, chatName: conversationName })} />
          <Row icon={tile(EyeOff, '')} iconBg="#636366" title={isChatHidden(lockKey) ? 'Unhide Chat' : 'Hide Chat'} onPress={() => {
            if (!isChatHidden(lockKey)) return navigation.navigate('HiddenChatsIntro', { chatId: lockKey, chatName: conversationName });
            unhideChat(lockKey);
            Toast.info(`${conversationName} is back in your list`);
          }} />
          <Row icon={tile(Timer, '')} iconBg="#3A3A44" title="Disappearing Messages" onPress={() => navigation.navigate('DisappearingMessages', { conversationId, isGroup: !!isGroup, peerUserId: peerUserId ? String(peerUserId) : undefined, isV1Chat: !!isV1Chat })} />
          <ReadReceiptsRow conversationId={conversationId} v2={useV2Block} />
          <Row icon={tile(KeyRound, '')} iconBg={colorss.success} title="Verify Encryption" onPress={() => navigation.navigate('SafetyNumber', { peerUserId, peerName: conversationName })} />
          {!isGroup ? <Row icon={tile(ShieldCheck, '')} iconBg="#0A84FF" title="Message Permissions" onPress={() => navigation.navigate('MessagePermissions')} /> : null}
          {!isGroup ? <Row icon={tile(TypeIcon, '')} iconBg="#8E8E99" title="Typing Indicator" onPress={() => navigation.navigate('TypingIndicator')} /> : null}
          {!isGroup ? <Row icon={tile(EyeOff, '')} iconBg="#8E8E99" title="Restrict" onPress={() => navigation.navigate('RestrictUser', { conversationId, peerName: conversationName, peerUserId })} /> : null}
        </Group>

        <View style={styles.dangerGap} />
        <Group>
          {!isGroup ? (
            <Row first icon={isBlocked ? tile(Unlock, '') : tile(Ban, '')} iconBg={colorss.error} destructive
              title={isBlocked ? `Unblock ${conversationName}` : `Block ${conversationName}`} onPress={run('block', () => setBlockSheet(true))} />
          ) : null}
          {!isGroup ? (
            <Row icon={tile(Flag, '')} iconBg={colorss.error} destructive title="Report"
              onPress={run('reportUser', () => setReportSheet(true))}
              />
          ) : null}
          {isGroup ? <Row first icon={tile(LogOut, '')} iconBg={colorss.error} destructive title="Leave Group" onPress={run('leave', handleLeave)} /> : null}
          <Row icon={tile(Trash, '')} iconBg={colorss.error} destructive title="Delete Chat" onPress={run('delete', handleDelete)} />
        </Group>
      </ScrollView>
    </View>
  );
};

export default ConversationActionScreen;

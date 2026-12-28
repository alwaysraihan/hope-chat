import { shareQuickReactions } from '../services/chatLook';
import { quickLineText, sendChatInfoLine } from '../services/chatInfoLines';
import { isMockGroupId, mockGroupMessages } from '../services/v2/mockGroup';
import { HISTORY_RESTORED_EVENT, forgetAt } from '../services/e2ee/archive';
import React, {
  createContext,
  Dispatch,
  RefObject,
  SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  AppState,
  DeviceEventEmitter,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IMessage } from 'react-native-gifted-chat';
import { Toast } from '../components/Toast';
import { isRequestLimit, sendRefusalCopy, slowModeWait } from '../services/v2/v2Http';
import { emitSendBlocked, sendStateFromRefusal } from '../services/v2/groupAdmin';
import { reportUserFlow } from '../services/reportAbuse';
import { removeFromIndex } from '../services/search/searchIndexStore';
import { buildReportMessages } from '../services/reportTranscript';
import {
  decryptIncoming,
  isV2Envelope,
  rememberOwnMessage,
} from '../services/e2ee/secureMessaging';
import {
  SENDER_KEYS_INSTALLED_EVENT,
  syncSenderKeys,
  syncSenderKeysOnMiss,
} from '../services/e2ee/groupSenderKeys';
import { cachePlaintext, readPlaintext } from '../services/e2ee/sessionStore';
import { getLocalNickname } from '../services/nicknameCache';
import { chatInfoLine } from '../services/chatInfoLineText';
import { isSenderKeyEnvelope, senderKeyCacheId } from '../services/e2ee/senderKey';
import {
  countTransientDecrypts,
  DECRYPT_GRACE_MS,
  DECRYPTING_TEXT,
  finalizePendingDecrypts,
  isDecryptPlaceholder,
  QUOTE_UNREADABLE_TEXT,
  settledPlaceholder,
} from '../services/e2ee/decryptState';
import {
  cachedPeerDeviceId,
  sealDirectMessage,
} from '../services/e2ee/peerSession';
import {
  launchCamera,
  launchImageLibrary,
  MediaType,
} from 'react-native-image-picker';

import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { resetReplayTo, setReplayTo } from '../redux/features/inbox/inboxSlice';
import { ExtendedMessage } from '../components/types/chat';
import { mergePendingMessages } from './mergePendingMessages';
import { waitForTurn } from './waitForTurn';
import { RELOAD_CHAT_LIST_EVENT, useChatsActions } from './ChatsContext';
import {
  deleteHopenityChatMessage,
  editHopenityChatMessage,
  fetchHopenityChatMessages,
  formatChatTime,
  acceptHopenityChatRequest,
  markHopenityChatRead,
  reactToMessage,
  fetchMessageReactions,
  sendHopenityChatMessageResult,
  type SendRefusal,
  type DeleteScope,
  uploadForChat,
} from '../services/chatService';
import {
  selectAuthToken,
  selectHopenityProfile,
  selectActivePage,
} from '../redux/features/auth/authSlice';
import { normalizeChatUserId } from '../utils/chatUserId';
import {
  DELETED_TEXT,
  INTRO_MESSAGE_ID,
  isServerEchoOfPending,
  mergeFetchedAsc,
  mergeIntroDesc,
  stripIntro,
  isWithinEditWindow,
} from '../utils/messageMerge';
import { keepDeliveryUpgrades, newestPeerMessageId as newestPeerId, readMarkDelay, seenThrough } from '../utils/receipts';
import { resolveImageUrl } from '../services/story/storyHopenityApi';
import { useGroupSeen, useMessageReceipts } from '../hooks/useMessageReceipts';
import { buildGroupKeyring } from '../services/e2ee/groupKeyring';
import { isEndToEndWire, sealTextForChat } from '../services/e2ee/sealForChat';
import {
  applyTimerMessage,
  DISAPPEARING_CHANGED_EVENT,
  effectiveTimer,
  goneAt,
  isExpired,
  readOwnTimer,
  timerKey,
  nextExpiryInMs,
  parseTimerText,
  timerSystemLine,
} from '../services/disappearing';
import { handleGroupMembersObserved } from '../services/e2ee/groupRekey';
import {
  readCachedGroupMembers,
  readKnownRosters,
  sameMembers,
  writeCachedGroupMembers,
} from '../services/e2ee/groupMemberCache';
import {
  mergeLocalCallLogsFromCache,
  readThreadMessagesCache,
  writeChatDirectoryCache,
  writeThreadMessagesCache,
} from '../services/offlineCache';
import {
  checkCameraPermission,
  reportPickerError,
  checkMicrophonePermission,
} from '../utils/permissions';
import {
  formatChatListPreview,
  mapApiMessageToTimeline,
  typedKindLabel,
} from '../services/chatMessagePreview';
import {
  CALL_OUTCOME_APPLIED_EVENT,
  type CallOutcomeAppliedPayload,
} from '../services/callOutcomeBus';
import { callSocket } from '../services/callSocket';
import { CHAT_READ_LOCALLY_EVENT, isChatOpen, setOpenChatId } from '../services/openChat';
import {
  extractMessageSenderId,
  extractOutgoingHint,
} from '../utils/extractMessageSender';
import {
  deriveConversationMessageKey,
  encryptMessagePayload,
  maybeDecryptContent,
} from '../services/e2ee/conversationCrypto';
import {
  encryptGroupMessage,
  maybeDecryptGroupContent,
} from '../services/e2ee/groupConversationCrypto';
import { fetchGroupInfo } from '../services/groupService';
import {
  APPEARANCE_CHANGED_EVENT,
  getAppLanguage,
  legacyDisappearingTimer,
  getEffectiveQuickReaction,
  setConvAppearance,
  getEffectiveReactionPalette,
  hasConvReactionPalette,
  shouldEncryptOutgoingMessages,
  getTypingIndicator,
} from '../services/chatPrefs';
import { shouldEmitTyping, shouldShowIncomingTyping } from '../services/typingGate';
import { acceptRelayedEffect, effectForText } from '../services/wordEffectMatch';

import { CHAT_SCREEN_WIDTH } from '../data/chatTemplates';

import { Dialog } from '../components/AppDialog';
import MediaViewer from '../components/message/MediaViewer';
import { chatMediaItems } from '../services/chatMediaItems';
import MediaPreviewSheet, { type PickedMedia } from '../components/message/v2/MediaPreviewSheet';
import DocumentPreviewSheet from '../components/message/v2/DocumentPreviewSheet';
import { pickDocument, type PickedDocument } from '../services/v2/documents';
import { wireLabel } from '../services/visibleText';
import { buildDocumentWire, extensionOfName, parseDocumentWire } from '../services/v2/documentWire';
import { translations } from '../i18n/translations';
import { finishUpload, getUploadSignal, setUploadProgress, startUpload } from '../services/v2/uploadProgress';
import RNFS from 'react-native-fs';
import { CHAT_VIDEO_COMPRESS_SHARE, prepareChatVideo, type PreparedChatVideo } from '../services/media/chatVideo';
import { clearOldTrims } from '../services/media/mediaEdit';
import { MAX_CHAT_VIDEO_MINUTES } from '../services/media/chatVideoPlan';
import { captionStep, localFileExists, retryPlan, type HeldCaption } from '../utils/messageRetry';
import { playSentSound } from '../services/uiSounds';
// Re-export for tests / tooling that imported from this module
export { DEFAULT_MESSAGES } from '../data/chatTemplates';

// ─── Constants ────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

// ─── Context shape ────────────────────────────────────────────────────────────

export type HandleLongPress = (
  setReactionTrayStyle: Dispatch<SetStateAction<ViewStyle>>,
  openTray: () => void,
  isRight: boolean,
) => void;

interface InboxContextValue {
  /** Encrypt text for this chat the same way a text message is. Null: refused. */
  sealOutgoing: (plain: string, ownId?: string) => Promise<string | null>;
  /** An older one-to-one chat, numbered separately from groups and newer chats. */
  isOldChat: boolean;
  /** Fetches the newest page now, for messages the server makes for us (a live location share). */
  refreshMessages: () => Promise<void>;
  // ── State
  messages: ExtendedMessage[];
  setText: (t: string) => void;
  initialText: string;
  setInitialText: (t: string) => void;
  user: { _id: string | number; [key: string]: any };
  insets: ReturnType<typeof useSafeAreaInsets>;
  width: number;
  refreshTrigger: number;
  isRecording: boolean;
  inputAnimation: Animated.Value;
  loadingMore: boolean;
  /** True while the first page of a thread is loading, so the screen doesn't look like an empty chat. */
  loadingFirstPage: boolean;
  /** The newest page has arrived (or failed), so paging further back is safe. */
  historyReady: boolean;
  hasMore: boolean;
  replyTo: ExtendedMessage | null;
  /** True while the other participant is actively typing in this conversation. */
  peerIsTyping: boolean;
  /** Who is typing right now, with whatever profile this thread knows. */
  typingUsers: Array<{ userId: string; name?: string; avatar?: string }>;
  /** Emoji to animate for a word effect, and a counter so repeats replay. */
  wordEffect: { emoji: string | null; burstId: number };

  // ── Message CRUD
  onSend: (msgs: ExtendedMessage[]) => void;
  loadEarlier: () => void;
  retryMessage: (message: IMessage) => void;
  /** Remove a message that never reached the server (local only). */
  discardMessage: (message: IMessage) => void;
  /** Other person's (or group's) display name when known. */
  peerName?: string;
  updateMessage: (id: string | number, patch: Partial<ExtendedMessage>) => void;
  deleteMessage: (id: string | number) => void;

  // ── Actions
  handleReact: (emoji: string, message: IMessage) => void;
  handleReply: (message: IMessage) => void;
  clearReply: () => void;
  handleDelete: (message: IMessage) => void;
  /** Own, text-only, confirmed messages can be edited for 10 minutes after sending. */
  canEditMessage: (message: IMessage) => boolean;
  handleEdit: (message: IMessage) => void;
  cancelEdit: () => void;
  editingMessage: ExtendedMessage | null;
  handleForward: (message: IMessage) => void;
  /** Report someone else's message (and offer to block). App Review 1.2. */
  handleReport: (message: IMessage) => void;
  forwardingMessage: ExtendedMessage | null;
  clearForwarding: () => void;
  handlePressReplyPreview: (messageId: string | number) => void;
  handleLongPress: HandleLongPress;

  // ── Media / camera
  handleCameraPress: () => void;
  handleDocumentPress: () => void;
  handleGalleryPress: () => void;

  // ── Seller product share
  sellerSheetVisible: boolean;
  openSellerSheet: () => void;
  closeSellerSheet: () => void;

  // ── Voice
  handleVoiceRecordingStart: () => void;
  handleVoiceRecordingComplete: (path: string, duration: number) => void;
  handleVoiceRecordingCancel: () => void;

  reactionEmojiRow: string[];
  /** Emoji the composer's one-tap button sends — this chat's quick reaction. */
  quickReaction: string;
  /** Changes it: for both people in a one-to-one chat, only here in a group. */
  changeQuickReaction: (emoji: string) => void;
  conversationId?: string;

  /** True when E2EE is active for the current conversation (DM or group). */
  isEncrypted: boolean;

  /** Group only: other members, for @mention suggestions in the composer. */
  mentionCandidates: Array<{ userId: string; name: string; avatar?: string | null }>;

  /**
   * Register a scroll-to-message function from InboxScreen once the
   * GiftedChat FlatList mounts. Calling this is a no-op after unmount.
   */
  registerScrollToMessage: (fn: (id: string | number) => void) => void;

  // ── Context
  wrapRef: RefObject<View | null>;
  swipeRef: RefObject<any | null>;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const InboxContext = createContext<InboxContextValue | null>(null);

// ─── Consumer hook ────────────────────────────────────────────────────────────

export function useInbox(): InboxContextValue {
  const ctx = useContext(InboxContext);
  if (!ctx) {
    throw new Error('useInbox must be used inside <InboxProvider>');
  }
  return ctx;
}

/**
 * What a single message row needs, with a STABLE identity.
 *
 * Bubbles used to read the whole inbox context, whose value changes on every
 * send, ack, refresh bump, typing ping and poll. A context change re-renders
 * every consumer regardless of React.memo, so each of those re-rendered every
 * bubble (and its reaction/swipe machinery) on screen — the phone visibly hung
 * while sending in longer threads. The functions here always call the latest
 * implementation, so rows only re-render when their own message changes.
 */
export type InboxRowActions = Pick<
  InboxContextValue,
  | 'handleReact'
  | 'handleReply'
  | 'handleDelete'
  | 'handleForward'
  | 'handleReport'
  | 'canEditMessage'
  | 'handleEdit'
  | 'handlePressReplyPreview'
  | 'retryMessage'
  | 'discardMessage'
  | 'reactionEmojiRow'
  | 'conversationId'
> & {
  /** DM only: my newest message the peer has seen, shown with their avatar. */
  seenMessageId: string | null;
  /** Group only: message id -> members whose "seen" avatar sits under it. */
  groupSeen: ReadonlyMap<string, string[]>;
  /** Group only: everyone who has seen this message, for the "Seen by" list. */
  groupSeenThrough: (messageId: string) => string[];
  groupMembers: ReadonlyArray<{ userId: string; name: string; avatar?: string | null }>;
  isGroup: boolean;
  /** An older one-to-one chat, numbered separately from groups and newer chats. */
  isOldChat: boolean;
  peerAvatarUrl: string | null;
  peerName: string;
  /** Opens this message's photo or video full screen, with the chat's others beside it. */
  openMedia: (messageId: string) => void;
};

const InboxRowActionsContext = createContext<InboxRowActions | null>(null);

export function useInboxRowActions(): InboxRowActions {
  const ctx = useContext(InboxRowActionsContext);
  if (!ctx) {
    throw new Error('useInboxRowActions must be used inside <InboxProvider>');
  }
  return ctx;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export interface ThreadIntroPeer {
  name: string;
  avatarUrl?: string | null;
  verified?: boolean;
  /** Override the default subtitle ("You're friends on Hopenity"). */
  subtitle?: string;
  /** Prompt text below the subtitle (defaults to "Say hi…"). */
  prompt?: string;
}

interface InboxProviderProps {
  children: React.ReactNode;
  /** When set, replaces the default seeded thread (e.g. chosen from home list). */
  seedMessages?: ExtendedMessage[];
  /** Stable id for pagination / future API (must match conversation list id). */
  conversationId?: string;
  /** Renders Hopenity-style “friends / say hi” ribbon at top of timeline. */
  threadIntroPeer?: ThreadIntroPeer;
  /** 1:1 other participant user id — required for E2EE key agreement. */
  peerUserId?: string | null;
  /** DM peer's photo and name, for the "seen" circle. */
  peerAvatarUrl?: string | null;
  peerName?: string;
  /** Group / multi-participant chats skip symmetric DM crypto. */
  isGroup?: boolean;
  /** True for chats that originated from the v1 API (have conversationKey). v2-native chats need v2 endpoints. */
  isV1Chat?: boolean;
  /** Optional server-provided reaction set for this thread. */
  remoteReactionPalette?: string[] | null;
  /** An incoming message request the user has not accepted yet. Replying accepts it. */
  needsAcceptance?: boolean;
  /** Called once the request is accepted on the server because the user replied. */
  onRequestAccepted?: () => void;
}

/** Human text for a refused send; the server's own wording when it gives one. */
function sendRefusalText(refusal: SendRefusal): string {
  const m = refusal.message.trim();
  if (isRequestLimit(refusal.body)) return m;
  if (/accept/i.test(m) && /wait/i.test(m)) {
    return 'Message request sent. You can send more once they accept.';
  }
  if (refusal.status === 429) return 'You are sending too fast. Wait a moment and try again.';
  if (/blocked/i.test(m)) return 'You can\'t send messages in this chat.';
  return m || 'This message could not be sent.';
}

/** Same effect again within this window is the same trigger, not a new one. */
const WORD_EFFECT_DEDUPE_MS = 3000;

/** A failed voice/photo/video bubble, reset to "uploading" for another attempt. */
function restartedUpload(failed: ExtendedMessage): ExtendedMessage {
  return {
    ...failed,
    pending: true,
    failed: false,
    media: { ...failed.media!, uploading: true, error: false, remoteUri: undefined, url: undefined },
  };
}

const DOCUMENT_REJECTIONS = { type: 'doc_bad_type', size: 'doc_too_big', empty: 'doc_empty', unreadable: 'doc_unreadable' } as const;

export function InboxProvider({
  children,
  seedMessages,
  conversationId: _conversationId,
  threadIntroPeer,
  peerUserId = null,
  peerAvatarUrl = null,
  peerName = '',
  isGroup = false,
  isV1Chat = false,
  remoteReactionPalette = null,
  needsAcceptance = false,
  onRequestAccepted,
}: InboxProviderProps) {
  // v2 endpoint is needed for groups AND for v2-native DMs (no conversationKey).
  // v1-native DMs (have conversationKey) use v1 endpoints.
  const useV2Messages = isGroup || !isV1Chat;
  const chatTimerKey = timerKey(_conversationId, useV2Messages);
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  /** Slow mode: retry is blocked until this time (ms). */
  const slowBlockedUntil = useRef(0);
  const wrapRef = useRef<View>(null);
  const swipeRef = useRef<any>(null);
  const token = useAppSelector(selectAuthToken);

  // ── Auth / user
  const gifted = useAppSelector(state => state.auth.giftedChatUser);
  const hopenityProfile = useAppSelector(selectHopenityProfile);
  const activePage = useAppSelector(selectActivePage);
  const user = useMemo(() => {
    const id =
      normalizeChatUserId(gifted?._id) ||
      normalizeChatUserId(hopenityProfile?.userId) ||
      'me';
    return {
      _id: id,
      name: gifted?.name ?? hopenityProfile?.displayName ?? 'You',
    };
  }, [gifted, hopenityProfile]);

  const localUserIdStr = useMemo(
    () => normalizeChatUserId(user._id) || String(user._id ?? ''),
    [user._id],
  );

  /**
   * Name + photo for everyone seen in this thread, from the group's member list
   * and from every message that arrived WITH a profile. A message that arrives
   * without one (a live push, a delegated send) is filled in from here instead
   * of rendering a blank avatar until the chat is reopened — and the group
   * typing indicator uses it to show who is typing.
   */
  const senderProfilesRef = useRef<Map<string, { name?: string; avatar?: string }>>(new Map());
  const [senderProfilesVersion, setSenderProfilesVersion] = useState(0);
  const [groupMembers, setGroupMembers] = useState<
    Array<{ userId: string; name: string; avatar?: string | null }>
  >([]);
  const rememberSenderProfile = useCallback(
    (userId: string, name?: string | null, avatar?: string | null): boolean => {
      const id = normalizeChatUserId(userId) || String(userId ?? '');
      if (!id || id === 'unknown') return false;
      const cleanName = name && name !== 'Unknown' ? String(name) : undefined;
      const cleanAvatar = avatar ? String(avatar) : undefined;
      if (!cleanName && !cleanAvatar) return false;
      const prev = senderProfilesRef.current.get(id);
      const next = {
        name: cleanName ?? prev?.name,
        avatar: cleanAvatar ?? prev?.avatar,
      };
      if (prev && prev.name === next.name && prev.avatar === next.avatar) return false;
      senderProfilesRef.current.set(id, next);
      return true;
    },
    [],
  );

  /** Symmetric DM key — used to decrypt HC1 payloads even if “send encrypted” is toggled off. */
  const dmCryptoKey = useMemo(() => {
    if (isGroup || !_conversationId || !peerUserId) return null;
    if (!localUserIdStr || localUserIdStr === 'me') return null;
    try {
      return deriveConversationMessageKey(
        localUserIdStr,
        peerUserId,
        _conversationId,
      );
    } catch {
      return null;
    }
  }, [isGroup, _conversationId, peerUserId, localUserIdStr]);

  /** Symmetric group key — derived once after fetching group members. */
  /**
   * Derive the group key from cached membership on the very first render, so
   * the thread never paints raw ciphertext while a round-trip is in flight.
   */
  const [groupCryptoKey, setGroupCryptoKey] = useState<Uint8Array | null>(() => {
    // Not gated on isE2eeEnabled(): that setting decides whether we ENCRYPT
    // (see shouldEncryptOutgoing). Reading still needs the key, or turning it
    // off left every existing group message stuck as ciphertext.
    if (!isGroup || !_conversationId) return null;
    try {
      // Stable key: available synchronously, no roster or network needed.
      return buildGroupKeyring(_conversationId, readCachedGroupMembers(_conversationId));
    } catch {
      return null;
    }
  });

  // Resolves once the key is known (or known to be unavailable). The send path
  // awaits this so a message composed before the key lands is still encrypted
  // rather than silently downgraded to plaintext.
  const groupKeyReadyRef = useRef<Promise<Uint8Array | null> | null>(null);

  useEffect(() => {
    if (!isGroup || !_conversationId || !token) {
      setGroupCryptoKey(null);
      groupKeyReadyRef.current = null;
      return;
    }

    let cancelled = false;
    const cachedMembers = readCachedGroupMembers(_conversationId);
    // The keyring from first render is already usable; only swap it when the
    // live roster teaches us a new fallback (avoids a pointless re-map).
    let current: Uint8Array | null = null;
    try {
      current = buildGroupKeyring(_conversationId, cachedMembers);
      groupKeyReadyRef.current = Promise.resolve(current);
    } catch {
      /* fall through to the fetch below */
    }

    // Learn the live roster so history sealed with it (legacy member-derived
    // key) opens too. It only ADDS a fallback — the sending key never moves.
    const pending = fetchGroupInfo(_conversationId, token)
      .then(info => {
        const memberIds = (info?.members ?? []).map(m => m.userId);
        if (!cancelled) {
          setGroupMembers(
            (info?.members ?? [])
              .filter(m => m?.userId && m.name)
              .map(m => ({ userId: String(m.userId), name: String(m.name), avatar: m.image ? resolveImageUrl(m.image) || null : null })),
          );
        }
        let learned = false;
        for (const m of info?.members ?? []) {
          if (m?.userId && rememberSenderProfile(String(m.userId), m.name, m.image ? resolveImageUrl(m.image) || null : null)) {
            learned = true;
          }
        }
        if (learned && !cancelled) setSenderProfilesVersion(v => v + 1);
        try {
          const isNewRoster =
            memberIds.length > 0 &&
            !readKnownRosters(_conversationId).some(r => sameMembers(r, memberIds));
          if (memberIds.length > 0 && !sameMembers(cachedMembers, memberIds)) {
            writeCachedGroupMembers(_conversationId, memberIds);
          }
          // Someone left: rotate our sender key so they cannot read new messages.
          handleGroupMembersObserved(_conversationId, memberIds);
          if (!isNewRoster && current) return current;
          const key = buildGroupKeyring(_conversationId, memberIds);
          current = key;
          if (!cancelled) setGroupCryptoKey(key);
          return key;
        } catch {
          return null;
        }
      })
      .catch(() => null);

    groupKeyReadyRef.current = pending;
    return () => {
      cancelled = true;
    };
  }, [isGroup, _conversationId, token, rememberSenderProfile]);

  /**
   * Await the group key before deciding whether to encrypt. Without this, a
   * message sent in the first moments after opening a group went out in
   * plaintext into an otherwise-encrypted thread.
   */
  const resolveGroupKey = useCallback(async (): Promise<Uint8Array | null> => {
    if (groupCryptoKey) return groupCryptoKey;
    if (!groupKeyReadyRef.current) return null;
    try {
      return await groupKeyReadyRef.current;
    } catch {
      return null;
    }
  }, [groupCryptoKey]);

  /**
   * Seal one group payload (text, media URL, edit). HCG2 sender keys when
   * every member device supports them, HCG1 otherwise; null means do not send
   * (a group that already uses HCG2 could not hand out its key).
   * `ownId` caches our own plaintext: our sender-key chain only moves forward.
   */
  const sealForGroup = useCallback(
    async (plain: string, ownId?: string): Promise<string | null> => {
      const gk = await resolveGroupKey(); // also waits for the live roster
      if (_conversationId && localUserIdStr && token) {
        // Same code as a notification reply (sealForChat.ts).
        return sealTextForChat({
          token,
          chatId: String(_conversationId),
          isGroup: true,
          localUserId: localUserIdStr,
          plain,
          ownId,
        });
      }
      return gk ? encryptGroupMessage(plain, gk) : plain;
    },
    [resolveGroupKey, _conversationId, localUserIdStr, token],
  );

  // Pending sender keys for this device: fetch them when a group opens.
  useEffect(() => {
    if (isGroup && token) void syncSenderKeys(token);
  }, [isGroup, token, _conversationId]);

  const shouldEncryptOutgoing = shouldEncryptOutgoingMessages() && (isGroup ? !!groupCryptoKey : !!dmCryptoKey);

  // Disappearing messages: the timer both phones agreed on through timer
  // messages (see services/disappearing.ts), else this phone's older setting.
  const [timerVersion, setTimerVersion] = useState(0);
  const disappearingTimer = useMemo(
    () => effectiveTimer(chatTimerKey, legacyDisappearingTimer(_conversationId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chatTimerKey, timerVersion],
  );
  const [disappearPulse, setDisappearPulse] = useState(0);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(DISAPPEARING_CHANGED_EVENT, (chatId: string) => {
      if (String(chatId) === String(_conversationId)) setTimerVersion(v => v + 1);
    });
    return () => sub.remove();
  }, [_conversationId]);

  // ── Redux reply state
  const replyTo = useAppSelector(
    state => state.inbox.replayTo,
  ) as ExtendedMessage | null;

  // ── Forward state
  const [forwardingMessage, setForwardingMessage] = useState<ExtendedMessage | null>(null);
  const clearForwarding = useCallback(() => setForwardingMessage(null), []);

  // ── Edit state — while set, the composer's send submits an edit instead
  const [editingMessage, setEditingMessage] = useState<ExtendedMessage | null>(null);

  // ── Message state
  // Single source of truth. `messages` (newest-first, with the intro card) is
  // derived — it used to be a second copy updated in lockstep, doubling every
  // state update and re-render.
  const [allMessages, setAllMessages] = useState<ExtendedMessage[]>([]);
  const messages = useMemo(
    () => mergeIntroDesc([...allMessages].reverse(), threadIntroPeer),
    [allMessages, threadIntroPeer],
  );
  const allMessagesRef = useRef<ExtendedMessage[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingFirstPage, setLoadingFirstPage] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const pageRef = useRef(1);
  allMessagesRef.current = allMessages;

  // ── Input state
  const [initialText, setInitialText] = useState('');

  // ── Typing indicator
  const [typingUserIds, setTypingUserIds] = useState<string[]>([]);
  const peerIsTyping = typingUserIds.length > 0;
  const [wordEffect, setWordEffect] = useState<{
    emoji: string | null;
    burstId: number;
  }>({ emoji: null, burstId: 0 });

  /** Play the burst locally; `burstId` bumps so the same word replays. */
  // One message can trigger the same effect twice (my own saved word AND the
  // sender's word-effect event): play it once.
  const lastEffectRef = useRef<{ emoji: string; at: number }>({ emoji: '', at: 0 });
  const playWordEffect = useCallback((emoji: string) => {
    if (!emoji) return;
    const now = Date.now();
    if (lastEffectRef.current.emoji === emoji && now - lastEffectRef.current.at < WORD_EFFECT_DEDUPE_MS) return;
    lastEffectRef.current = { emoji, at: now };
    setWordEffect(prev => ({ emoji, burstId: prev.burstId + 1 }));
  }, []);
  /** Last "typing" ping sent, for throttling. 0 = free to ping immediately. */
  const lastTypingPingRef = useRef(0);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Recording state
  const [isRecording, setIsRecording] = useState(false);

  // ── Refresh trigger — forces ChatMessageBox re-render after reactions / replies
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const bumpRefresh = useCallback(() => setRefreshTrigger(n => n + 1), []);
  const seenMessageId = useMessageReceipts({
    conversationId: _conversationId,
    me: localUserIdStr,
    peerUserId,
    isGroup,
    messages: allMessages,
    setMessages: setAllMessages,
    onChange: bumpRefresh,
  });

  const groupSeen = useGroupSeen(_conversationId, localUserIdStr, isGroup, allMessages);

  const { setConversations } = useChatsActions();
  const needsAcceptanceRef = useRef(needsAcceptance);
  needsAcceptanceRef.current = needsAcceptance;
  const onRequestAcceptedRef = useRef(onRequestAccepted);
  onRequestAcceptedRef.current = onRequestAccepted;

  // Bumped when appearance prefs change (Quick reactions / Theme screens), so
  // the palette and quick reaction below are re-read without reopening the chat.
  const [appearanceVersion, setAppearanceVersion] = useState(0);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      APPEARANCE_CHANGED_EVENT,
      (e: { conversationId: string | null } | undefined) => {
        if (e?.conversationId && e.conversationId !== _conversationId) return;
        setAppearanceVersion(v => v + 1);
      },
    );
    return () => sub.remove();
  }, [_conversationId]);

  // Memoised: a fresh array every render would invalidate the context value.
  //
  // A palette the user picked for THIS chat wins. The server palette used to
  // come first unconditionally, so in any chat that had one, the emojis chosen
  // in Quick reactions were saved and never shown.
  const reactionEmojiRow = useMemo(
    () =>
      hasConvReactionPalette(_conversationId)
        ? getEffectiveReactionPalette(_conversationId)
        : remoteReactionPalette && remoteReactionPalette.length > 0
          ? remoteReactionPalette.slice(0, 8)
          : getEffectiveReactionPalette(_conversationId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [remoteReactionPalette, _conversationId, appearanceVersion],
  );
  const quickReaction = useMemo(
    () => getEffectiveQuickReaction(_conversationId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [_conversationId, appearanceVersion],
  );
  const changeQuickReaction = useCallback((emoji: string) => {
    if (!_conversationId || emoji === getEffectiveQuickReaction(_conversationId)) return;
    if (isGroup || activePage) return setConvAppearance(_conversationId, { quickReaction: emoji });
    void shareQuickReactions(_conversationId, { quick: emoji }, token, useV2Messages).then(ok => {
      if (!ok) return Toast.error('Could not save. Check your connection and try again.');
      void sendChatInfoLine({ id: _conversationId, isV1Chat, peerUserId }, quickLineText(emoji), token, user._id);
    });
  }, [_conversationId, isGroup, activePage, token, useV2Messages, isV1Chat, peerUserId, user._id]);

  const mapHopenityMessage = useCallback(
    (raw: any): ExtendedMessage => {
      const sender = raw.sender ?? {};
      // senderPage is present when the message was sent by a page account
      const senderPage: Record<string, unknown> | null =
        raw.senderPage ?? raw.sender_page ?? null;
      const rawDict = raw as Record<string, unknown>;
      const extracted = extractMessageSenderId(rawDict);
      const rawSid =
        extracted ||
        (raw.senderId ??
          raw.sender_id ??
          raw.userId ??
          raw.user_id ??
          raw.fromUserId ??
          raw.from_user_id ??
          sender.user_id ??
          sender.id ??
          sender.userId ??
          sender.user?.id ??
          sender.user?._id ??
          raw.memberId ??
          raw.senderUserId ??
          raw.createdByUserId);
      const senderId =
        rawSid != null && String(rawSid).trim() !== ''
          ? String(rawSid).trim()
          : '';
      // Page name takes priority over user name for page-sent messages
      const senderName =
        (senderPage?.name ? String(senderPage.name) : null) ??
        (sender.name ? String(sender.name) : null) ??
        String(raw.senderName ?? raw.sender_name ?? 'Unknown');
      // `image` is often a stored path ("photos/…", "cdn2:…"), not a link: made absolute here, or
      // the bubble showed an empty circle while the chat list (which resolves it) had the photo.
      const senderAvatar: string | undefined =
        (senderPage?.image ? resolveImageUrl(String(senderPage.image), Number(senderPage.cdn_no) || null) : null) ||
        (sender.image ? resolveImageUrl(String(sender.image), Number(sender.cdn_no) || null) : null) ||
        (sender.avatar ? resolveImageUrl(String(sender.avatar), Number(sender.cdn_no) || null) : null) ||
        undefined;
      const createdAtRaw = raw.createdAt ?? raw.created_at;
      const id = String(raw.id ?? `${_conversationId ?? 'chat'}_${Date.now()}`);

      const rawObj = { ...(raw as Record<string, unknown>) };
      const rawContent = String(rawObj.content ?? rawObj.text ?? '').trimStart();
      // Set only when a group envelope fails to decrypt with the key we
      // currently hold — carried onto the parsed message so the retro-decrypt
      // sweep below can retry it once our member-list cache (and therefore
      // our derived key) catches up, without ever rendering the raw envelope.
      let pendingCipherText: string | undefined;
      if (isV2Envelope(rawContent) || isSenderKeyEnvelope(rawContent)) {
        // New scheme. decryptIncoming reads the plaintext cache first, so this
        // is a cache hit for every message after the first — which is what
        // keeps a long thread instant instead of re-walking the ratchet.
        const isEdited = Boolean(raw.editedAt ?? raw.edited_at);
        const cacheId = senderKeyCacheId(id, rawContent, isEdited);
        rawObj.content = decryptIncoming(
          cacheId,
          _conversationId ?? '',
          cachedPeerDeviceId(peerUserId ?? '') ?? '',
          rawContent,
          { dm: dmCryptoKey, group: groupCryptoKey },
          { senderUserId: senderId },
        );
        if (isSenderKeyEnvelope(rawContent) && readPlaintext(cacheId, String(_conversationId ?? '')) == null) {
          // The sender's key has not reached this device yet. Keep the envelope
          // so it can be retried once the key is installed, and fetch it now.
          pendingCipherText = rawContent;
          if (token) syncSenderKeysOnMiss(token);
        }
      } else if (dmCryptoKey && rawContent.startsWith('HC1:')) {
        const attempt = maybeDecryptContent(rawContent, dmCryptoKey);
        if (attempt === rawContent) {
          // Never render the envelope. Kept for the sweep below; finalized to
          // an honest "can't decrypt" if no key opens it within the grace time.
          rawObj.content = DECRYPTING_TEXT;
          pendingCipherText = rawContent;
        } else {
          rawObj.content = attempt;
        }
      } else if (groupCryptoKey && rawContent.startsWith('HCG1:')) {
        const attempt = maybeDecryptGroupContent(rawContent, groupCryptoKey);
        if (attempt === rawContent) {
          // Our key didn't open this — almost always because this device's
          // cached member list is stale relative to whatever the sender used
          // (the legacy group key is derived from the member list, so ANY
          // membership change instantly changes it for everyone, and each
          // device only catches up whenever its own fetchGroupInfo refresh
          // lands). That is the "some people see plaintext, some see raw
          // ciphertext" report — never show the envelope itself; wait for the
          // sweep below to retry with a fresher key.
          rawObj.content = DECRYPTING_TEXT;
          pendingCipherText = rawContent;
        } else {
          rawObj.content = attempt;
        }
      } else if (rawContent.startsWith('HC1:') || rawContent.startsWith('HCG1:')) {
        // Envelope with no key available YET.
        //
        // Group keys are derived from the member list, which needs a network
        // round trip (fetchGroupInfo), so on first open groupCryptoKey is null
        // for a moment. The raw envelope used to go straight into message state
        // and render — that is the "HCG1:…" flash before the text appears.
        // WhatsApp/Telegram never show this because their keys are local and
        // decryption happens before the message reaches the UI.
        //
        // We cannot make the key local, but we can refuse to render internals:
        // show a neutral placeholder and let the re-map swap in the real text
        // when the key lands.
        rawObj.content = DECRYPTING_TEXT;
        pendingCipherText = rawContent;
      }

      const parsed = mapApiMessageToTimeline(rawObj);

      let media = parsed.media;
      let pendingMediaCipher: { remoteUri?: string; url?: string } | undefined;
      // HC2 media, decrypted through the same path (and the same cache) as text.
      if (media?.remoteUri && (isV2Envelope(media.remoteUri) || isSenderKeyEnvelope(media.remoteUri))) {
        const envelope = media.remoteUri;
        media = {
          ...media,
          remoteUri: decryptIncoming(
            `${id}:remote`,
            _conversationId ?? '',
            cachedPeerDeviceId(peerUserId ?? '') ?? '',
            envelope,
            { dm: dmCryptoKey, group: groupCryptoKey },
            { senderUserId: senderId },
          ),
        };
        if (isSenderKeyEnvelope(envelope) && readPlaintext(`${id}:remote`, String(_conversationId ?? '')) == null) {
          // Key not here yet: no URL rather than a placeholder string as a URL.
          media = { ...media, remoteUri: undefined };
          pendingMediaCipher = { ...pendingMediaCipher, remoteUri: envelope };
        }
      }
      if (media?.url && (isV2Envelope(media.url) || isSenderKeyEnvelope(media.url))) {
        const envelope = media.url;
        media = {
          ...media,
          url: decryptIncoming(
            `${id}:url`,
            _conversationId ?? '',
            cachedPeerDeviceId(peerUserId ?? '') ?? '',
            envelope,
            { dm: dmCryptoKey, group: groupCryptoKey },
            { senderUserId: senderId },
          ),
        };
        if (isSenderKeyEnvelope(envelope) && readPlaintext(`${id}:url`, String(_conversationId ?? '')) == null) {
          media = { ...media, url: undefined };
          pendingMediaCipher = { ...pendingMediaCipher, url: envelope };
        }
      }
      if (pendingMediaCipher && token) syncSenderKeysOnMiss(token);
      if (dmCryptoKey && media?.remoteUri?.startsWith('HC1:')) {
        const attempt = maybeDecryptContent(media.remoteUri, dmCryptoKey);
        // Never hand an envelope to <Image>/<Video> as if it were a URL.
        media = { ...media, remoteUri: attempt === media.remoteUri ? undefined : attempt };
      }
      if (dmCryptoKey && media?.url?.startsWith('HC1:')) {
        const attempt = maybeDecryptContent(media.url!, dmCryptoKey);
        media = { ...media, url: attempt === media.url ? undefined : attempt };
      }
      if (groupCryptoKey && media?.remoteUri?.startsWith('HCG1:')) {
        const attempt = maybeDecryptGroupContent(media.remoteUri, groupCryptoKey);
        // A stale key leaves this unchanged — never hand a raw envelope to an
        // <Image>/<Video> source as if it were a real URL; drop it instead so
        // this render falls back to no-media rather than a broken fetch.
        media = { ...media, remoteUri: attempt === media.remoteUri ? undefined : attempt };
      }
      if (groupCryptoKey && media?.url?.startsWith('HCG1:')) {
        const attempt = maybeDecryptGroupContent(media.url!, groupCryptoKey);
        media = { ...media, url: attempt === media.url ? undefined : attempt };
      }

      const hint = extractOutgoingHint(rawDict);
      const peer = peerUserId ? normalizeChatUserId(peerUserId) || peerUserId : '';
      const rawSender =
        (senderId && (normalizeChatUserId(senderId) || senderId)) || '';

      const idSame = (a: string, b: string): boolean => {
        if (!a || !b) return false;
        if (a === b) return true;
        if (
          /^\d+$/.test(a) &&
          /^\d+$/.test(b) &&
          Number(a) === Number(b)
        ) {
          return true;
        }
        return false;
      };

      let resolvedUid = rawSender;
      if (hint === true && localUserIdStr) {
        resolvedUid = normalizeChatUserId(localUserIdStr) || localUserIdStr;
      } else if (hint === false && peer) {
        resolvedUid = peer;
      } else if (
        hint !== true &&
        hint !== false &&
        rawSender &&
        localUserIdStr &&
        peer
      ) {
        const loc =
          normalizeChatUserId(localUserIdStr) || String(localUserIdStr);
        if (idSame(rawSender, loc)) {
          resolvedUid = loc;
        } else if (idSame(rawSender, peer)) {
          resolvedUid = peer;
        } else {
          resolvedUid = rawSender;
        }
      } else if (!resolvedUid || resolvedUid === 'unknown') {
        if (!isGroup && peer && localUserIdStr && localUserIdStr !== 'me') {
          const loc = normalizeChatUserId(localUserIdStr) || localUserIdStr;
          const meta = (rawObj.metadata ?? {}) as Record<string, unknown>;
          const metaSender =
            meta.senderId ??
            meta.sender_id ??
            meta.fromUserId ??
            meta.userId;
          const metaStr =
            metaSender != null && String(metaSender).trim() !== ''
              ? String(metaSender).trim()
              : '';
          const metaNorm = metaStr
            ? normalizeChatUserId(metaStr) || metaStr
            : '';
          if (metaNorm && idSame(metaNorm, loc)) {
            resolvedUid = loc;
          } else if (metaNorm && idSame(metaNorm, peer)) {
            resolvedUid = peer;
          } else {
            resolvedUid = 'unknown';
          }
        } else {
          resolvedUid = 'unknown';
        }
      }

      const rawReplyTo = raw.replyTo ?? raw.reply_to;
      const replyToSenderPage: Record<string, unknown> | null =
        rawReplyTo?.senderPage ?? rawReplyTo?.sender_page ?? null;
      // The quoted message needs the SAME treatment as the message itself:
      // decrypted, and with its media mapped.
      //
      //  - text was used raw, so replying to an encrypted message quoted the
      //    literal "HC1:…" ciphertext.
      //  - media was hardcoded `undefined`, so a reply to a photo/video/voice
      //    had nothing to render a thumbnail or a "🎤 Voice message" label from
      //    and fell through to the text field — which for a media message is
      //    the raw file URL. That is the "voice shows a link" report.
      const rawReplyContent = String(
        rawReplyTo?.content ?? rawReplyTo?.text ?? '',
      ).trimStart();
      let replyText = rawReplyContent;
      const quotedId = String(rawReplyTo?.id ?? rawReplyTo?._id ?? '');
      const quotedIsCipher =
        rawReplyContent.startsWith('HC1:') ||
        rawReplyContent.startsWith('HCG1:') ||
        isV2Envelope(rawReplyContent) ||
        isSenderKeyEnvelope(rawReplyContent);
      // The quoted message is usually already on screen (or in the plaintext
      // cache) decrypted — reuse that before trying keys, and it is the ONLY
      // way to quote an HC2 message, whose ratchet key is single-use.
      const quotedLocal =
        quotedIsCipher && quotedId
          ? readPlaintext(quotedId, String(_conversationId ?? '')) ??
            (() => {
              const t = allMessagesRef.current.find(m => String(m._id) === quotedId)?.text;
              return t && !isDecryptPlaceholder(t) ? String(t) : null;
            })()
          : null;
      if (quotedLocal) {
        replyText = quotedLocal;
      } else if (isV2Envelope(rawReplyContent) || isSenderKeyEnvelope(rawReplyContent)) {
        // Ratchet keys are single-use: a quote reads the cache or nothing.
        replyText = QUOTE_UNREADABLE_TEXT;
      } else if (dmCryptoKey && rawReplyContent.startsWith('HC1:')) {
        const attempt = maybeDecryptContent(rawReplyContent, dmCryptoKey);
        replyText = attempt === rawReplyContent ? QUOTE_UNREADABLE_TEXT : attempt;
      } else if (groupCryptoKey && rawReplyContent.startsWith('HCG1:')) {
        const attempt = maybeDecryptGroupContent(rawReplyContent, groupCryptoKey);
        // Same stale-key case as the main message above — never show the
        // quoted message's raw envelope.
        replyText = attempt === rawReplyContent ? QUOTE_UNREADABLE_TEXT : attempt;
      } else if (rawReplyContent.startsWith('HCG1:') || rawReplyContent.startsWith('HC1:')) {
        replyText = QUOTE_UNREADABLE_TEXT;
      }

      let replyMedia = rawReplyTo
        ? mapApiMessageToTimeline({ ...rawReplyTo, content: replyText }).media
        : undefined;
      if (dmCryptoKey && replyMedia?.url?.startsWith('HC1:')) {
        replyMedia = { ...replyMedia, url: maybeDecryptContent(replyMedia.url, dmCryptoKey) };
      }
      if (dmCryptoKey && replyMedia?.remoteUri?.startsWith('HC1:')) {
        replyMedia = {
          ...replyMedia,
          remoteUri: maybeDecryptContent(replyMedia.remoteUri, dmCryptoKey),
        };
      }

      const quotedDocument = parseDocumentWire(replyText);
      if (quotedDocument) replyText = typedKindLabel('file', quotedDocument);

      const replyToMapped = rawReplyTo
        ? {
            _id: String(rawReplyTo.id ?? rawReplyTo._id ?? ''),
            // Media messages carry a URL as their content — showing that as the
            // quote is meaningless, so let ReplyPreview use its media label.
            text: replyMedia ? '' : replyText,
            media: replyMedia,
            user: (() => {
              const uid = String(
                rawReplyTo.sender?.user_id ?? rawReplyTo.senderUserId ?? rawReplyTo.senderId ?? '',
              );
              const name = replyToSenderPage?.name
                ? String(replyToSenderPage.name)
                : rawReplyTo.sender?.name
                  ? String(rawReplyTo.sender.name)
                  : '';
              const avatar = replyToSenderPage?.image
                ? String(replyToSenderPage.image)
                : rawReplyTo.sender?.image
                  ? String(rawReplyTo.sender.image)
                  : undefined;
              return { _id: uid, name, avatar };
            })(),
          }
        : undefined;

      // Learn from rows that carry a profile; fill rows that do not.
      const hasRealName = !!senderName && senderName !== 'Unknown';
      const profileKey = rawSender || resolvedUid;
      if (profileKey && (hasRealName || senderAvatar)) {
        rememberSenderProfile(profileKey, hasRealName ? senderName : null, senderAvatar ?? null);
      }
      const knownProfile = profileKey
        ? senderProfilesRef.current.get(normalizeChatUserId(profileKey) || profileKey)
        : undefined;
      const nickname =
        isGroup && _conversationId && profileKey
          ? getLocalNickname(_conversationId, normalizeChatUserId(profileKey) || profileKey)
          : '';
      const displayName =
        nickname ||
        ((hasRealName ? senderName : undefined) ?? knownProfile?.name ?? senderName);
      const displayAvatar = senderAvatar ?? knownProfile?.avatar;

      // A disappearing-messages timer change: a system line, not a bubble.
      const timerSeconds = parseTimerText(parsed.text);
      if (timerSeconds != null) {
        const byMe = idSame(resolvedUid, normalizeChatUserId(localUserIdStr) || localUserIdStr);
        parsed.text = timerSystemLine(timerSeconds, byMe, String(displayName ?? ''), getAppLanguage());
        parsed.messageKind = 'system';
      }
      const infoLine = chatInfoLine(
        parsed.text,
        idSame(resolvedUid, normalizeChatUserId(localUserIdStr) || localUserIdStr),
        displayName,
        getAppLanguage(),
      );
      if (infoLine) {
        parsed.text = infoLine;
        parsed.messageKind = 'system';
      }

      return {
        _id: id,
        ...(timerSeconds != null ? { timerSeconds } : {}),
        // Already finalized once (earlier map, same session): keep the final
        // text instead of flashing "Decrypting…" again on every poll.
        text: settledPlaceholder(id, parsed.text, pendingCipherText),
        createdAt: createdAtRaw ? new Date(createdAtRaw) : new Date(),
        user: {
          _id: resolvedUid,
          name: displayName,
          avatar: displayAvatar,
        },
        media,
        messageKind: parsed.messageKind,
        poll: parsed.poll,
        ...(parsed.kind ? { kind: parsed.kind, kindMeta: parsed.kindMeta } : {}),
        ...(parsed.forwarded ? { forwarded: true } : {}),
        donationRequest: parsed.donationRequest,
        bookingCard: parsed.bookingCard,
        storyReply: parsed.storyReply,
        delivery: parsed.delivery,
        ...(Array.isArray(raw.readByUserIds) ? { readByUserIds: raw.readByUserIds.map(String) } : {}),
        outgoingHint: hint,
        replyTo: replyToMapped,
        pendingCipherText,
        ...(pendingMediaCipher ? { pendingMediaCipher } : {}),
        ...(Array.isArray(raw.reactions)
          ? {
              reactions: (raw.reactions as Array<Record<string, unknown>>).map(r => ({
                emoji: String(r.emoji ?? ''),
                userId: String(r.userId ?? r.user_id ?? ''),
                userName: String(
                  (r.user as { name?: string } | undefined)?.name ?? r.userName ?? '',
                ),
                avatar:
                  (r.user as { image?: string | null } | undefined)?.image ?? null,
              })),
            }
          : {}),
        ...(raw.deletedAt ?? raw.deleted_at
          ? { deleted: true, text: DELETED_TEXT, media: undefined, reactions: [] }
          : {}),
        ...(raw.editedAt ?? raw.edited_at
          ? { editedAt: String(raw.editedAt ?? raw.edited_at) }
          : {}),
      };
    },
    // groupCryptoKey is intentionally a dependency: it resolves asynchronously
    // (after an extra fetchGroupInfo round-trip), and this memo must be
    // recreated once it's available — otherwise every call after that point
    // keeps closing over the earlier `null`, decryption is silently skipped,
    // and messages that had already been decrypted (via the retro-decrypt
    // pass below) flip back to raw ciphertext on the next 15s poll.
    [_conversationId, dmCryptoKey, groupCryptoKey, localUserIdStr, peerUserId, isGroup, rememberSenderProfile, token],
  );

  // Always-fresh handle to mapHopenityMessage that doesn't itself trigger
  // effects. Needed so the initial-load effect below can call the up-to-date
  // (correctly decrypting) mapper without depending on it directly — if it
  // did, the effect would re-run the instant groupCryptoKey resolves, which
  // synchronously resets messages to the (still-ciphertext) session cache
  // before the subsequent fetch re-decrypts them: a visible
  // decrypted → ciphertext → decrypted flicker.
  const mapHopenityMessageRef = useRef(mapHopenityMessage);
  mapHopenityMessageRef.current = mapHopenityMessage;

  // seedMessages gets a new array reference on almost every inbox poll (the
  // whole `conversations` list re-renders for unrelated previews/unread
  // counts), not just when this thread's own messages change. Reading it via
  // ref keeps the initial-load effect below off that churn — without this it
  // was in the effect's deps and re-ran on every poll, resetting pageRef to 1
  // and discarding any older messages "load earlier" had just prepended.
  const seedMessagesRef = useRef(seedMessages);
  seedMessagesRef.current = seedMessages;

  const sentAtOf = (m: ExtendedMessage) =>
    m.createdAt instanceof Date
      ? m.createdAt.getTime()
      : new Date(m.createdAt as string | number | Date).getTime();

  // Timer messages in the thread -> the timer for this chat, on both phones.
  // The chat list may have applied a change first, so re-read on every new load.
  useEffect(() => {
    if (!_conversationId) return;
    for (const m of messages) {
      if (m.timerSeconds == null || m.pending || m.failed) continue;
      applyTimerMessage(chatTimerKey, m.timerSeconds, sentAtOf(m));
    }
    setTimerVersion(v => v + 1);
  }, [messages, _conversationId, chatTimerKey]);

  const handledGone = useRef(new Set<string>());
  // What disappeared or was deleted for everyone also leaves this phone's saved texts, the search and the backup.
  useEffect(() => {
    if (!_conversationId || !chatTimerKey) return;
    const chat = String(_conversationId);
    // Only the timer both people see: this phone's own default hides, it does not delete from other phones.
    const shared = readOwnTimer(chatTimerKey) ? effectiveTimer(chatTimerKey, null) : null;
    const gone: string[] = [];
    for (const m of messages) {
      if (m.pending || m.failed || m.timerSeconds != null) continue;
      const at = m.deleted ? 1 : goneAt(sentAtOf(m), shared);
      if (at == null) continue;
      const isGone = at <= Date.now();
      const once = `${chatTimerKey}/${m._id}/${at}/${isGone}`;
      if (handledGone.current.has(once)) continue;
      handledGone.current.add(once);
      forgetAt(chat, String(m._id), at);
      if (isGone) gone.push(String(m._id));
    }
    if (gone.length > 0) removeFromIndex(chat, gone);
  }, [messages, _conversationId, chatTimerKey, timerVersion, disappearPulse]);

  const messagesForUi = useMemo(() => {
    if (!disappearingTimer) return messages;
    const now = Date.now();
    return messages.filter(m => {
      if (m.threadIntro || m._id === INTRO_MESSAGE_ID) return true;
      return !isExpired(sentAtOf(m), disappearingTimer, now);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, disappearingTimer, disappearPulse]);

  // One wake-up for the next message due to disappear (not a polling loop).
  useEffect(() => {
    const ms = nextExpiryInMs(messagesForUi.map(sentAtOf), disappearingTimer);
    if (ms == null) return;
    const t = setTimeout(() => setDisappearPulse(p => p + 1), Math.min(ms + 250, 2_147_000_000));
    return () => clearTimeout(t);
  }, [messagesForUi, disappearingTimer]);
  const updateConversationPreview = useCallback(
    (content: string, timestamp: string | Date | number) => {
      if (!_conversationId) return;
      const iso =
        typeof timestamp === 'number'
          ? new Date(timestamp).toISOString()
          : typeof timestamp === 'string'
            ? timestamp
            : timestamp.toISOString();
      const timeStr = formatChatTime(iso);
      setConversations(prev => {
        const idx = prev.findIndex(c => c.id === _conversationId);
        if (idx < 0) return prev;
        const row = {
          ...prev[idx],
          preview: content,
          time: timeStr,
          unreadCount: 0,
          // Keep the sort key in step with the visual bump, or the row returns
          // to its old position the next time the list is sorted or restored
          // from cache.
          sortAt: new Date(iso).getTime() || Date.now(),
        };
        const next = [row, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
        // Persist new order so cold-start cache reflects the latest message.
        if (localUserIdStr && localUserIdStr !== 'me') {
          writeChatDirectoryCache(localUserIdStr, next);
        }
        return next;
      });
    },
    [_conversationId, localUserIdStr, setConversations],
  );

  // ── Persist thread cache after every send (Fix: messages survive back-navigation) ──
  // Only write when allMessages actually has content and we're in an active conversation.
  // This ensures optimistically-added messages are in cache before the server fetch
  // returns, preventing them from "disappearing" when the user goes back and re-enters.
  // Debounced: serialising the whole thread to disk on EVERY state change (each
  // keystroke-adjacent update, ack, reaction, poll) blocked the JS thread. The
  // latest snapshot is flushed when the thread closes so nothing is lost.
  const cacheSnapshotRef = useRef<{ id: string; msgs: ExtendedMessage[]; v2: boolean } | null>(null);
  const timerRef = useRef(disappearingTimer);
  timerRef.current = disappearingTimer;
  const keptOnPhone = (list: ExtendedMessage[]) => list.filter(m => m.timerSeconds != null || !isExpired(sentAtOf(m), timerRef.current));
  useEffect(() => {
    if (!_conversationId || allMessages.length === 0) return;
    cacheSnapshotRef.current = { id: _conversationId, msgs: allMessages, v2: useV2Messages };
    const t = setTimeout(() => {
      const snap = cacheSnapshotRef.current;
      if (snap) writeThreadMessagesCache(snap.id, keptOnPhone(snap.msgs), snap.v2);
      cacheSnapshotRef.current = null;
    }, 1200);
    return () => clearTimeout(t);
  }, [_conversationId, allMessages]);
  useEffect(
    () => () => {
      const snap = cacheSnapshotRef.current;
      if (snap) writeThreadMessagesCache(snap.id, keptOnPhone(snap.msgs), snap.v2);
    },
    [],
  );

  // ── Animations
  const inputAnimation = useRef(new Animated.Value(0)).current;

  // ─── Helpers ───────────────────────────────────────────────────────────────

  const animateInput = useCallback(
    (toValue: number) => {
      Animated.timing(inputAnimation, {
        toValue,
        duration: 200,
        useNativeDriver: true,
      }).start();
    },
    [inputAnimation],
  );

  // ─── Initial load ──────────────────────────────────────────────────────────

  useEffect(() => {
    pageRef.current = 1;
    const cached =
      _conversationId && token
        ? readThreadMessagesCache(_conversationId, useV2Messages)
        : null;
    const fromSeed = seedMessagesRef.current?.length ? seedMessagesRef.current : [];
    const base = fromSeed.length
      ? fromSeed
      : cached?.length
        ? cached
        : [];

    // Dev-only demo group: seed its sample messages and never hit the server.
    if (isMockGroupId(_conversationId)) {
      setAllMessages(mockGroupMessages(localUserIdStr));
      setHasMore(false);
      setLoadingMore(false);
      return;
    }

    setLoadingMore(false);
    // Provider is keyed per conversation, so anything already in state is this
    // thread's. Don't wipe it with the (reaction-less) list snapshot when this
    // effect re-runs — that made reactions flash to 0 until the refetch landed.
    setAllMessages(prev => (prev.length ? prev : base));
    
    setHasMore(!!(_conversationId && token));

    if (!_conversationId || !token) {
      setHasMore(false);
      return;
    }

    // Messages are already on screen from the cache: tell the sender now, not after the history loads.
    const shownPeerId = AppState.currentState === 'active' ? newestPeerId(base, localUserIdStr) : null;
    if (shownPeerId) markReadRef.current();

    const load = async () => {
      try {
        const page = await fetchHopenityChatMessages(_conversationId, token, {
          limit: PAGE_SIZE,
          isGroup: useV2Messages,
        });
        const fetched = page.messages ?? [];
        const mapped = fetched.map((raw: any) => mapHopenityMessageRef.current(raw));
        // Normalise to ascending order (oldest first) before storing.
        // v2 groups return messages newest-first; v1 DMs return oldest-first.
        // Without this sort, group messages render in reverse (newest at top).
        mapped.sort((a, b) => {
          const getMs = (m: ExtendedMessage) => {
            const r = m.createdAt as unknown;
            return r instanceof Date ? r.getTime() : new Date(r as string | number).getTime();
          };
          return getMs(a) - getMs(b);
        });
        const mergedAsc = mergeLocalCallLogsFromCache(_conversationId, mapped);
        // Preserve any pending/failed messages from the current state that the
        // API hasn't confirmed yet.  Race: user sends message → navigates back
        // before the API responds → re-enters → load() runs → API response
        // doesn't include the not-yet-processed message → it disappears.
        // By keeping pending entries that aren't already in the server response
        // (matched by _id) we prevent the optimistic message from vanishing.
        // A pending bubble whose echo is already in the server response (matched
        // by content — the ack may not have swapped its client id yet) must be
        // dropped, not kept, or the message shows twice.
        const keepPending = (m: ExtendedMessage, serverIds: Set<string>) =>
          (m.pending || m.failed) &&
          !serverIds.has(String(m._id)) &&
          !mergedAsc.some(s => isServerEchoOfPending(m, s));
        setAllMessages(prev => {
          const serverIds = new Set(mergedAsc.map(m => String(m._id)));
          const pendingToKeep = prev.filter(m => keepPending(m, serverIds));
          const fresh = keepDeliveryUpgrades(prev, mergedAsc);
          return mergePendingMessages(fresh, pendingToKeep);
        });
        
        setHasMore(
          page.pagination?.hasMore ??
            fetched.length >= PAGE_SIZE,
        );
        writeThreadMessagesCache(_conversationId, keptOnPhone(mergedAsc), useV2Messages);
        // Route by generation: v2-native DMs must hit the v2 read endpoint or a
        // colliding v1 chat id gets marked read instead (shared numeric id space).
        if (!needsAcceptanceRef.current && (!shownPeerId || newestPeerId(mergedAsc, localUserIdStr) !== shownPeerId)) {
          markHopenityChatRead(_conversationId, token, isGroup, useV2Messages).catch(() => undefined);
        }
      } catch (err) {
        console.error('[InboxProvider] load chat messages error:', err);
      } finally {
        setHistoryReady(true);
      }
    };

    load();
    // mapHopenityMessage and seedMessages are intentionally NOT dependencies —
    // see mapHopenityMessageRef / seedMessagesRef above. This effect should
    // only run on a genuine conversation switch / reconnect, not every time
    // the group crypto key resolves or the inbox list re-renders (those are
    // handled by the retro-decrypt pass + fresh polls / loadEarlier).
  }, [_conversationId, token, threadIntroPeer, useV2Messages, isGroup]);

  // ─── Replying to a message request accepts it ─────────────────────────────
  // The server refuses a reply until the request is accepted, so every send path
  // (text, voice, media) awaits this first. Single-flight: quick double sends
  // share one accept call.
  const acceptFlightRef = useRef<Promise<boolean> | null>(null);
  /** Tail of the text-send queue; see deliverMessage. */
  const sendChainRef = useRef<Promise<void>>(Promise.resolve());
  const ensureRequestAccepted = useCallback((): Promise<boolean> => {
    if (!needsAcceptanceRef.current) return Promise.resolve(true);
    if (!_conversationId || !token) return Promise.resolve(false);
    if (!acceptFlightRef.current) {
      acceptFlightRef.current = acceptHopenityChatRequest(_conversationId, token, { preferV2: useV2Messages })
        .then(({ ok, message }) => {
          if (!ok) {
            Toast.error(message ?? 'Could not accept this request. Try again.');
            return false;
          }
          needsAcceptanceRef.current = false;
          onRequestAcceptedRef.current?.();
          markReadRef.current();
          return true;
        })
        .finally(() => {
          acceptFlightRef.current = null;
        });
    }
    return acceptFlightRef.current;
  }, [_conversationId, token, useV2Messages]);

  // ─── Read receipts while the chat is open ─────────────────────────────────
  // The chat used to be marked read only once, on open. Anything that arrived
  // while the user was looking at it stayed unread on the server, so the row
  // came back "unread" the moment they left.
  const markReadRef = useRef<() => void>(() => undefined);
  markReadRef.current = () => {
    if (!_conversationId || !token) return;
    // A request stays private: no read receipt until the user accepts or replies.
    if (needsAcceptanceRef.current) return;
    markHopenityChatRead(_conversationId, token, isGroup, useV2Messages).catch(() => undefined);
    DeviceEventEmitter.emit(CHAT_READ_LOCALLY_EVENT, _conversationId);
  };

  useEffect(() => {
    if (!_conversationId) return undefined;
    setOpenChatId(_conversationId);
    DeviceEventEmitter.emit(CHAT_READ_LOCALLY_EVENT, _conversationId);
    // Back from the background with the chat still open — what arrived meanwhile is now seen.
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') markReadRef.current();
    });
    return () => {
      sub.remove();
      if (isChatOpen(_conversationId)) setOpenChatId(null);
      markReadRef.current();
    };
  }, [_conversationId]);

  const newestPeerMessageId = useMemo(
    () => newestPeerId(allMessages, String(user._id)),
    [allMessages, user._id],
  );

  const lastMarkedPeerIdRef = useRef<string | null>(null);
  const lastMarkedAtRef = useRef(0);
  useEffect(() => {
    if (!newestPeerMessageId) return undefined;
    // The first value is the history the open-time load already marked read.
    if (lastMarkedPeerIdRef.current == null) {
      lastMarkedPeerIdRef.current = newestPeerMessageId;
      return undefined;
    }
    if (lastMarkedPeerIdRef.current === newestPeerMessageId) return undefined;
    if (AppState.currentState !== 'active') return undefined;
    const t = setTimeout(() => {
      lastMarkedPeerIdRef.current = newestPeerMessageId;
      lastMarkedAtRef.current = Date.now();
      markReadRef.current();
    }, readMarkDelay(Date.now(), lastMarkedAtRef.current));
    return () => clearTimeout(t);
  }, [newestPeerMessageId]);

  // ─── Live poll: fetch new messages, on-demand (socket push) and every 15 s
  // as a fallback while this chat is open ────────────────────────────────────
  const pollMessagesNow = useCallback(async () => {
    if (!_conversationId || !token) return;
    try {
      const page = await fetchHopenityChatMessages(_conversationId, token, {
        limit: PAGE_SIZE,
        isGroup: useV2Messages,
      });
      const fetched = page.messages ?? [];
      const mapped = fetched.map(mapHopenityMessage);
      mapped.sort((a, b) => {
        const toMs = (t: unknown) =>
          t instanceof Date ? t.getTime() : new Date(t as string | number).getTime();
        return toMs(a.createdAt) - toMs(b.createdAt);
      });
      setAllMessages(prev => {
        const merged = mergeFetchedAsc(prev, mapped);
        if (!merged) return prev;
        writeThreadMessagesCache(_conversationId, keptOnPhone(merged), useV2Messages);
        return merged;
      });
      
    } catch { /* silent — stale UI is fine, next poll will retry */ }
  }, [_conversationId, token, useV2Messages, mapHopenityMessage, threadIntroPeer]);

  useEffect(() => {
    if (!_conversationId || !token) return;
    const id = setInterval(() => { if (AppState.currentState === 'active') void pollMessagesNow(); }, 15_000);
    return () => clearInterval(id);
  }, [_conversationId, token, pollMessagesNow]);

  // ─── Fetch messages ────────────────────────────────────────────────────────

  const fetchMessages = useCallback(
    async (page: number) => {
      if (!_conversationId || !token) {
        setLoadingMore(false);
        return;
      }

      setLoadingMore(page > 1);
      if (page === 1) setLoadingFirstPage(true);

      try {
        const oldestIdRaw = page > 1 ? allMessages[0]?._id : undefined;
        const before =
          oldestIdRaw !== undefined ? String(oldestIdRaw) : undefined;
        if (__DEV__) {
          console.log('[HopeChat DEBUG][inbox] fetchMessages request', {
            page, before, allMessagesLen: allMessages.length, isGroup: useV2Messages,
          });
        }
        const res = await fetchHopenityChatMessages(_conversationId, token, {
          limit: PAGE_SIZE,
          before,
          isGroup: useV2Messages,
        });
        const chunk = res.messages ?? [];
        if (__DEV__) {
          console.log('[HopeChat DEBUG][inbox] fetchMessages response', {
            page,
            chunkLen: chunk.length,
            pagination: res.pagination,
            firstId: chunk[0] ? (chunk[0] as Record<string, unknown>).id : undefined,
            lastId: chunk[chunk.length - 1] ? (chunk[chunk.length - 1] as Record<string, unknown>).id : undefined,
          });
        }
        const mapped = chunk.map(mapHopenityMessage);
        // Normalise to ascending (oldest first) regardless of API version order.
        mapped.sort((a, b) => {
          const getMs = (m: ExtendedMessage) => {
            const r = m.createdAt as unknown;
            return r instanceof Date ? r.getTime() : new Date(r as string | number).getTime();
          };
          return getMs(a) - getMs(b);
        });

        let nextAsc: ExtendedMessage[];

        if (page === 1) {
          nextAsc = _conversationId
            ? mergeLocalCallLogsFromCache(_conversationId, mapped)
            : mapped;
        } else {
          // The same page can arrive twice (a fast double scroll, or a poll in
          // between), so never add a message that is already in the thread.
          const known = new Set(allMessages.map(m => String(m._id)));
          nextAsc = [...mapped.filter(m => !known.has(String(m._id))), ...allMessages];
        }

        setAllMessages(nextAsc);
        const desc = [...nextAsc].reverse();
        
        setHasMore(
          res.pagination?.hasMore ?? chunk.length >= PAGE_SIZE,
        );
        if (page === 1 && _conversationId) {
          writeThreadMessagesCache(_conversationId, keptOnPhone(nextAsc), useV2Messages);
        }
      } catch (err) {
        console.error('[InboxProvider] fetchMessages error:', err);
      } finally {
        setLoadingMore(false);
        if (page === 1) setLoadingFirstPage(false);
      }
    },
    [_conversationId, token, allMessages, useV2Messages, mapHopenityMessage, threadIntroPeer],
  );

  // ─── Pagination ────────────────────────────────────────────────────────────

  const loadEarlier = useCallback(() => {
    if (__DEV__) {
      console.log('[HopeChat DEBUG][inbox] loadEarlier called', { loadingMore, hasMore, nextPage: pageRef.current + 1 });
    }
    if (loadingMore || !hasMore) {
      if (__DEV__) console.log('[HopeChat DEBUG][inbox] loadEarlier BLOCKED', { loadingMore, hasMore });
      return;
    }
    const next = pageRef.current + 1;
    pageRef.current = next;
    fetchMessages(next);
  }, [loadingMore, hasMore, fetchMessages]);

  // ─── Message CRUD ──────────────────────────────────────────────────────────

  const appendMessage = useCallback(
    (msg: ExtendedMessage) => {
      
      setAllMessages(prev => [...prev, msg]);
    },
    [threadIntroPeer],
  );

  /**
   * Append unless the id is already present. The socket push and the 15s poll
   * can both deliver the same row, and GiftedChat renders duplicate keys as
   * duplicate bubbles.
   */
  const appendMessageIfNew = useCallback(
    (msg: ExtendedMessage) => {
      
      setAllMessages(prev =>
        prev.some(m => String(m._id) === String(msg._id)) ? prev : [...prev, msg],
      );
    },
    [threadIntroPeer],
  );

  const updateMessage = useCallback(
    (id: string | number, patch: Partial<ExtendedMessage>) => {
      const apply = (m: ExtendedMessage) =>
        String(m._id) === String(id) ? { ...m, ...patch } : m;
      
      setAllMessages(prev => prev.map(apply));
      bumpRefresh();
    },
    [bumpRefresh, threadIntroPeer],
  );

  /**
   * Send-ack: swap the optimistic client id for the server id. If the poll
   * already inserted the server copy, drop the optimistic bubble instead of
   * ending up with two rows sharing one _id.
   */
  /**
   * Client id → server id for messages whose send was acknowledged. A reply
   * composed against a bubble that was still sending carries the CLIENT id;
   * the server cannot resolve that, stores no reply, and the other person saw
   * a plain message with no quote — "reply to a new message does not show".
   */
  const ackedIdsRef = useRef<Map<string, string>>(new Map());

  // A send can finish after the chat was closed; then it stays quiet.
  const navigation = useNavigation();
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const confirmMessage = useCallback(
    (localId: string | number, patch: Partial<ExtendedMessage>) => {
      const serverId = patch._id != null ? String(patch._id) : null;
      if (serverId && serverId !== String(localId)) {
        ackedIdsRef.current.set(String(localId), serverId);
      }
      const apply = (list: ExtendedMessage[]) => {
        const optimistic = list.find(m => m._id === localId);
        const serverCopyExists =
          serverId != null &&
          serverId !== String(localId) &&
          list.some(m => String(m._id) === serverId);
        if (serverCopyExists) {
          // The poll already inserted the server copy. Keep it, but never let
          // it show a lock placeholder where the optimistic bubble had the text.
          return list
            .filter(m => m._id !== localId)
            .map(m =>
              String(m._id) === serverId &&
              optimistic?.text &&
              isDecryptPlaceholder(m.text)
                ? {
                    ...m,
                    text: optimistic.text,
                    pendingCipherText: undefined,
                    ...(optimistic.kind ? { kind: optimistic.kind, kindMeta: optimistic.kindMeta } : {}),
                  }
                : m,
            );
        }
        return list.map(m => (m._id === localId ? { ...m, ...patch } : m));
      };
      
      setAllMessages(prev => apply(prev));
      bumpRefresh();
      // Only the send paths call this, once, when the server acknowledges.
      if (mountedRef.current && navigation.isFocused()) playSentSound();
    },
    [bumpRefresh, threadIntroPeer, navigation],
  );

  const deleteMessage = useCallback(
    (id: string | number) => {
      
      setAllMessages(prev => prev.filter(m => String(m._id) !== String(id)));
      bumpRefresh();
    },
    [bumpRefresh, threadIntroPeer],
  );

  useEffect(() => {
    if (!_conversationId) return;
    const sub = DeviceEventEmitter.addListener(
      CALL_OUTCOME_APPLIED_EVENT,
      (payload: CallOutcomeAppliedPayload) => {
        if (payload.conversationId !== _conversationId) return;
        const msg = payload.message;
        appendMessage(msg);
        const preview = String(msg.text ?? '');
        updateConversationPreview(preview, msg.createdAt ?? new Date());
      },
    );
    return () => sub.remove();
  }, [
    _conversationId,
    appendMessage,
    updateConversationPreview,
  ]);

  // ─── Socket: join chat room for real-time message_deleted events ──────────────
  useEffect(() => {
    if (!_conversationId) return;
    callSocket.joinChatRoom(_conversationId);

    // Deleted for everyone: keep a tombstone ("This message was deleted"), like
    // WhatsApp, instead of making the bubble silently vanish.
    const unsubDeleted = callSocket.onMessageDeleted(({ chatId, messageId }) => {
      if (String(chatId) !== String(_conversationId)) return;
      updateMessage(String(messageId), {
        deleted: true,
        text: DELETED_TEXT,
        media: undefined,
        reactions: [],
      });
    });

    // A peer edited a message: apply it instantly instead of waiting for a poll.
    const unsubEdited = callSocket.onMessageEdited(({ chatId, message }) => {
      if (String(chatId) !== String(_conversationId)) return;
      try {
        const mapped = mapHopenityMessageRef.current(message);
        if (!mapped.text || isDecryptPlaceholder(mapped.text)) {
          pollMessagesNow();
          return;
        }
        updateMessage(mapped._id, { text: mapped.text, editedAt: mapped.editedAt });
        DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
      } catch {
        pollMessagesNow();
      }
    });

    // Reactions (anyone's, including my other devices) arrive as the full list.
    // Live events and v2 (group) message lists carry only userId + emoji. Ask the
    // reactions endpoint for the people behind them and patch the message.
    const hydrateReactionProfiles = (messageId: string) => {
      if (!token) return;
      void fetchMessageReactions(_conversationId, messageId, token).then(rows => {
        if (!rows.length) {
          pollMessagesNow();
          return;
        }
        const byUser = new Map(rows.map(r => [r.userId, r]));
        setAllMessages(prev =>
          prev.map(m => {
            if (String(m._id) !== String(messageId) || !m.reactions?.length) return m;
            return {
              ...m,
              reactions: m.reactions.map(r => {
                const p = byUser.get(r.userId);
                if (!p) return r;
                return {
                  ...r,
                  userName: r.userName && r.userName !== 'You' ? r.userName : p.userName,
                  avatar: r.avatar || p.avatar || null,
                };
              }),
            };
          }),
        );
        bumpRefresh();
      });
    };

    const unsubReaction = callSocket.onMessageReaction(({ chatId, messageId, reactions, delta }) => {
      // v1 events carry no chatId; the message id is unique enough to match locally.
      if (chatId && String(chatId) !== String(_conversationId)) return;
      if (delta) {
        setAllMessages(prev =>
          prev.map(m => {
            if (String(m._id) !== String(messageId)) return m;
            const others = (m.reactions ?? []).filter(r => r.userId !== delta.userId);
            const prior = (m.reactions ?? []).find(r => r.userId === delta.userId);
            const next = delta.removed
              ? others
              : [...others, { emoji: delta.emoji, userId: delta.userId, userName: prior?.userName ?? '' }];
            return { ...m, reactions: next };
          }),
        );
        bumpRefresh();
        // Live events carry no profile; pull name/photo from the thread fetch.
        if (!delta.removed) hydrateReactionProfiles(messageId);
        return;
      }
      setAllMessages(prev =>
        prev.map(m =>
          String(m._id) !== String(messageId)
            ? m
            : {
                ...m,
                reactions: reactions.map(r => ({
                  emoji: r.emoji,
                  userId: r.userId,
                  // Keep the profile we already know for this person.
                  userName:
                    String(r.userId) === String(localUserIdStr)
                      ? 'You'
                      : (m.reactions ?? []).find(x => x.userId === r.userId)?.userName ?? '',
                })),
              },
        ),
      );
      bumpRefresh();
      if (reactions.length) hydrateReactionProfiles(messageId);
    });

    // Fetch the new message immediately when the socket event arrives, instead
    // of waiting for the 15s poll — this is what made incoming messages feel
    // slower than the sender's own optimistic echo.
    const unsubNew = callSocket.onNewMessage(({ chatId, message }) => {
      if (String(chatId) !== String(_conversationId)) return;

      // The server pushes the whole message row. Render it immediately — the
      // old path threw the payload away and refetched the thread over REST,
      // which added a full round-trip to every incoming message and is what
      // made chatting feel laggy even with both people online.
      if (message) {
        try {
          const mapped = mapHopenityMessage(message);
          // Skip our own echo: the optimistic bubble is already on screen, and
          // the chat list already moved this row when we sent — a full
          // directory refetch for our own message was pure overhead on send.
          if (String(mapped.user._id) !== String(localUserIdStr)) {
            appendMessageIfNew(mapped);
            // A word I configured, arriving from them, animates on my side too.
            const incomingEffect = effectForText(mapped.text);
            if (incomingEffect) playWordEffect(incomingEffect.emoji);
            DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
          }
          return;
        } catch {
          // Malformed or an encrypted shape we can't map yet — fall back.
        }
      }

      pollMessagesNow();
      DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
    });

    // The peer matched a word effect on their side. The emoji rides along with
    // the event, so it plays here even if this device has no such word saved.
    const unsubWordEffect = callSocket.onWordEffect(({ chatId, emoji, word, fromUserId }) => {
      if (String(chatId) !== String(_conversationId)) return;
      if (fromUserId && String(fromUserId) === String(localUserIdStr)) return;
      if (!acceptRelayedEffect(word)) return;
      playWordEffect(emoji);
    });

    // The backend suppresses the push banner for a message whenever the recipient's
    // socket is joined to this chat's room (it assumes that means they're already
    // looking at it live). That's correct while the app is foregrounded, but this
    // effect only re-runs on navigation/unmount — backgrounding the app (or just
    // switching to another app) does NOT unmount this screen, so the join lingered
    // forever and every message to this chat silently stopped pushing a notification
    // until the socket eventually dropped. Leave the room the moment the app leaves
    // the foreground, and rejoin if the user comes back to this same screen.
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        callSocket.joinChatRoom(_conversationId);
      } else {
        callSocket.leaveChatRoom(_conversationId);
      }
    });

    return () => {
      callSocket.leaveChatRoom(_conversationId);
      appStateSub.remove();
      unsubDeleted();
      unsubEdited();
      unsubReaction();
      unsubNew();
      unsubWordEffect();
    };
  }, [
    _conversationId,
    appendMessageIfNew,
    deleteMessage,
    updateMessage,
    useV2Messages,
    localUserIdStr,
    mapHopenityMessage,
    playWordEffect,
    pollMessagesNow,
    token,
    bumpRefresh,
  ]);

  // ─── Retro-decrypt: groupCryptoKey is derived asynchronously (after an
  // extra fetchGroupInfo round-trip, or a member-list cache that just caught
  // up with a recent membership change), so a group message can be mapped
  // before the RIGHT key is available. `pendingCipherText` is where the real
  // ciphertext for a still-placeholder message lives (see the mapping above —
  // `.text` itself is only ever the "🔒 Decrypting…" placeholder, never the raw
  // envelope). Retry every such message whenever the key changes.
  useEffect(() => {
    const key = isGroup ? groupCryptoKey : dmCryptoKey;
    if (!key) return;
    const prefix = isGroup ? 'HCG1:' : 'HC1:';
    const open = isGroup ? maybeDecryptGroupContent : maybeDecryptContent;
    setAllMessages(prev => {
      let changed = false;
      const out = prev.map(m => {
        // Backward-compat: a message stored before this field existed could
        // still have raw ciphertext sitting directly in `.text`.
        const cipher = m.pendingCipherText ?? (String(m.text ?? '').startsWith(prefix) ? m.text : undefined);
        if (!cipher || !cipher.startsWith(prefix)) return m;
        const plain = open(cipher, key);
        if (plain === cipher) return m; // still doesn't open — the timer below finalizes it
        changed = true;
        return { ...m, text: plain, pendingCipherText: undefined };
      });
      return changed ? out : prev;
    });
  }, [groupCryptoKey, dmCryptoKey, isGroup, threadIntroPeer]);

  // ─── Never "Decrypting…" forever. A message still on the transient
  // placeholder after the grace time gets its final, actionable text. Its
  // ciphertext stays in `pendingCipherText`, so a key that arrives later
  // (sender keys, a new roster) still swaps in the real text. One timer per
  // change in the count, so this cannot loop: after it fires the count is 0.
  const transientDecrypts = useMemo(() => countTransientDecrypts(allMessages), [allMessages]);
  useEffect(() => {
    if (transientDecrypts === 0) return;
    const t = setTimeout(() => {
      setAllMessages(prev => finalizePendingDecrypts(prev));
    }, DECRYPT_GRACE_MS);
    return () => clearTimeout(t);
  }, [transientDecrypts]);

  // ─── Sender keys arrived (HCG2): retry messages that were waiting on them.
  useEffect(() => {
    if (!isGroup || !_conversationId) return;
    const groupId = String(_conversationId);
    const retry = (m: ExtendedMessage): ExtendedMessage => {
      const sender = String(m.user?._id ?? '');
      const open = (msgId: string, wire: string) => {
        const out = decryptIncoming(msgId, groupId, '', wire, undefined, { senderUserId: sender });
        return readPlaintext(msgId, groupId) != null ? out : null;
      };
      let next = m;
      const cipher = m.pendingCipherText;
      if (cipher && isSenderKeyEnvelope(cipher)) {
        const plain = open(senderKeyCacheId(String(m._id), cipher, Boolean(m.editedAt)), cipher);
        if (plain != null) next = { ...next, text: plain, pendingCipherText: undefined };
      }
      const pm = m.pendingMediaCipher;
      if (pm) {
        const remoteUri = pm.remoteUri ? open(`${m._id}:remote`, pm.remoteUri) : null;
        const url = pm.url ? open(`${m._id}:url`, pm.url) : null;
        const still = {
          ...(pm.remoteUri && remoteUri == null ? { remoteUri: pm.remoteUri } : {}),
          ...(pm.url && url == null ? { url: pm.url } : {}),
        };
        if (remoteUri != null || url != null) {
          next = {
            ...next,
            media: next.media
              ? {
                  ...next.media,
                  ...(remoteUri != null ? { remoteUri } : {}),
                  ...(url != null ? { url } : {}),
                }
              : next.media,
            pendingMediaCipher: Object.keys(still).length > 0 ? still : undefined,
          };
        }
      }
      return next;
    };
    const sub = DeviceEventEmitter.addListener(
      SENDER_KEYS_INSTALLED_EVENT,
      (e: { groupIds?: string[] } | undefined) => {
        if (!e?.groupIds?.includes(groupId)) return;
        setAllMessages(prev => {
          let changed = false;
          const out = prev.map(m => {
            if (!m.pendingCipherText && !m.pendingMediaCipher) return m;
            const r = retry(m);
            if (r !== m) changed = true;
            return r;
          });
          return changed ? out : prev;
        });
      },
    );
    return () => sub.remove();
  }, [isGroup, _conversationId]);

  // ─── Earlier messages came back from the backup: read this chat again if it shows any it could not open.
  const reloadRef = useRef<() => void>(() => undefined);
  reloadRef.current = () => {
    if (!allMessages.some(m => isDecryptPlaceholder(m.text))) return;
    pageRef.current = 1;
    void fetchMessages(1);
  };
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(HISTORY_RESTORED_EVENT, () => reloadRef.current());
    return () => sub.remove();
  }, []);

  // ─── Backfill sender profiles ─────────────────────────────────────────────
  // Once the member list (or a later message) teaches us someone's name/photo,
  // patch bubbles of theirs that rendered without one.
  useEffect(() => {
    if (senderProfilesVersion === 0) return;
    setAllMessages(prev => {
      let changed = false;
      const next = prev.map(m => {
        const uid = String(m.user?._id ?? '');
        const known = senderProfilesRef.current.get(normalizeChatUserId(uid) || uid);
        if (!known) return m;
        const needsName = !m.user?.name || m.user.name === 'Unknown';
        const needsAvatar = !m.user?.avatar;
        if ((!needsName || !known.name) && (!needsAvatar || !known.avatar)) return m;
        changed = true;
        return {
          ...m,
          user: {
            ...m.user,
            name: needsName && known.name ? known.name : m.user.name,
            avatar: needsAvatar && known.avatar ? known.avatar : m.user.avatar,
          },
        };
      });
      return changed ? next : prev;
    });
  }, [senderProfilesVersion]);

  // ─── Socket: typing indicator ──────────────────────────────────────────────
  // Tracked PER USER: in a group several people can type at once, and one
  // person's stop event used to clear the indicator for everyone.
  useEffect(() => {
    if (!_conversationId) return;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const stop = (uid: string) => {
      const t = timers.get(uid);
      if (t) clearTimeout(t);
      timers.delete(uid);
      setTypingUserIds(prev => (prev.includes(uid) ? prev.filter(x => x !== uid) : prev));
    };

    const unsubTyping = callSocket.onUserTyping(({ chatId, userId }) => {
      if (!shouldShowIncomingTyping(getTypingIndicator())) return;
      if (String(chatId) !== String(_conversationId)) return;
      if (localUserIdStr && String(userId) === String(localUserIdStr)) return;
      const uid = normalizeChatUserId(String(userId ?? '')) || String(userId ?? '');
      setTypingUserIds(prev => (prev.includes(uid) ? prev : [...prev, uid]));
      const existing = timers.get(uid);
      if (existing) clearTimeout(existing);
      // Safety net in case a stop_typing event is dropped.
      timers.set(uid, setTimeout(() => stop(uid), 5000));
    });

    const unsubStoppedTyping = callSocket.onUserStoppedTyping(({ chatId, userId }) => {
      if (String(chatId) !== String(_conversationId)) return;
      if (localUserIdStr && String(userId) === String(localUserIdStr)) return;
      stop(normalizeChatUserId(String(userId ?? '')) || String(userId ?? ''));
    });

    // A message from someone means they stopped typing — without this their
    // indicator lingered under the message they had just sent.
    const unsubNewForTyping = callSocket.onNewMessage(({ chatId, message }) => {
      if (String(chatId) !== String(_conversationId) || !message) return;
      const row = message as Record<string, unknown>;
      const sid = String((row.senderId ?? row.sender_id ?? '') as string);
      if (sid) stop(normalizeChatUserId(sid) || sid);
    });

    return () => {
      unsubTyping();
      unsubStoppedTyping();
      unsubNewForTyping();
      timers.forEach(t => clearTimeout(t));
      timers.clear();
      setTypingUserIds([]);
    };
  }, [_conversationId, localUserIdStr]);

  const typingUsers = useMemo(
    () =>
      typingUserIds.map(uid => {
        const known = senderProfilesRef.current.get(uid);
        return { userId: uid, name: known?.name, avatar: known?.avatar };
      }),
    // senderProfilesVersion: a profile learned mid-typing should appear.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [typingUserIds, senderProfilesVersion],
  );

  /** Throttle window for "still typing" pings — see setText. */
  const TYPING_PING_MS = 2500;
  /** Silence after which the peer's indicator should clear. */
  const TYPING_STOP_MS = 2000;

  const setText = useCallback(
    (t: string) => {
      if (!_conversationId || !localUserIdStr) return;
      // Opening a chat reports an empty composer: that is not typing. A request stays private.
      if (!t.trim() || needsAcceptanceRef.current) {
        if (lastTypingPingRef.current > 0) {
          lastTypingPingRef.current = 0;
          callSocket.emitStopTyping(_conversationId, localUserIdStr);
        }
        return;
      }

      // Throttled: this fired a socket emit on EVERY keystroke, so a normal
      // sentence sent 40+ messages, each of which the server answered with two
      // database queries to resolve participants. One ping every 2.5s conveys
      // exactly the same thing — the peer's indicator is refreshed well inside
      // its own 5s safety timeout.
      const now = Date.now();
      if (!shouldEmitTyping(getTypingIndicator())) return;
      if (now - lastTypingPingRef.current > TYPING_PING_MS) {
        lastTypingPingRef.current = now;
        callSocket.emitTyping(_conversationId, localUserIdStr);
      }

      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        // Allow the next keystroke after the pause to ping immediately.
        lastTypingPingRef.current = 0;
        callSocket.emitStopTyping(_conversationId, localUserIdStr);
      }, TYPING_STOP_MS);
    },
    [_conversationId, localUserIdStr],
  );

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      // Leaving the thread mid-word used to leave the peer's indicator running
      // until their 5s fallback — tell them explicitly.
      if (_conversationId && localUserIdStr && lastTypingPingRef.current > 0) {
        lastTypingPingRef.current = 0;
        callSocket.emitStopTyping(_conversationId, localUserIdStr);
      }
    };
  }, [_conversationId, localUserIdStr]);

  // ─── Edit text ─────────────────────────────────────────────────────────────

  const sealOutgoingRef = useRef<(plain: string) => Promise<string | null>>(async () => null);
  const submitEdit = useCallback(
    async (target: ExtendedMessage, nextText: string) => {
      const plain = nextText.trim();
      const prevText = target.text ?? '';
      const prevEditedAt = target.editedAt;
      if (!plain || plain === prevText) return;
      // The time can run out while the edit is being typed.
      if (!isWithinEditWindow(target.createdAt)) {
        Toast.info('Too late to edit. You can edit a message for 10 minutes after sending it.');
        return;
      }

      // Optimistic update; rolled back if the server rejects it.
      updateMessage(target._id, { text: plain, editedAt: new Date().toISOString() });

      if (!_conversationId || !token) return;
      let wire = plain;
      // Sealed like a new message, never in the old format: the server must not learn the new text of an encrypted one.
      const sealed = await sealOutgoingRef.current(plain).catch(() => null);
      if (sealed == null) {
        updateMessage(target._id, { text: prevText, editedAt: prevEditedAt });
        Toast.error('Could not send securely. Try again in a moment.');
        return;
      }
      wire = sealed;
      if (isEndToEndWire(sealed)) cachePlaintext(senderKeyCacheId(String(target._id), sealed, true), plain, { chat: String(_conversationId) });
      const { ok, editedAt, error } = await editHopenityChatMessage(
        target._id,
        wire,
        token,
        useV2Messages,
      );
      if (!ok) {
        updateMessage(target._id, { text: prevText, editedAt: prevEditedAt });
        Toast.error(error ?? 'Couldn’t edit the message. Try again.');
        return;
      }
      if (editedAt) updateMessage(target._id, { editedAt });
      DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
    },
    [
      updateMessage,
      _conversationId,
      token,
      shouldEncryptOutgoing,
      isGroup,
      sealForGroup,
      dmCryptoKey,
      useV2Messages,
    ],
  );

  // ─── Send text / media ─────────────────────────────────────────────────────

  /**
   * The server id to quote. A numeric id is already a server id; a client id is
   * mapped through ackedIdsRef, waiting briefly when that message's own send is
   * still in flight. Gives up (sends without a quote) rather than block forever.
   */
  const resolveReplyToId = useCallback(
    async (replyToId: string | number | null): Promise<string | number | null> => {
      if (replyToId == null) return null;
      const raw = String(replyToId);
      if (/^\d+$/.test(raw)) return replyToId;
      for (let waited = 0; waited <= 10_000; waited += 250) {
        const acked = ackedIdsRef.current.get(raw);
        if (acked) return acked;
        const target = allMessagesRef.current.find(m => String(m._id) === raw);
        // Gone, or failed to send: there is nothing on the server to quote.
        if (!target || target.failed) return null;
        await new Promise<void>(r => setTimeout(r, 250));
      }
      return null;
    },
    [],
  );

  /** Encrypt + POST one already-appended (optimistic) message. Also used by retry. */
  /**
   * Encrypt outgoing text for this chat exactly as a normal text message is
   * encrypted. Returns null when an already-encrypted chat refuses to fall back.
   * `ownId` caches our own plaintext for formats whose key is single-use.
   */
  const sealOutgoing = useCallback(
    async (plain: string, ownId?: string): Promise<string | null> => {
      if (!shouldEncryptOutgoingMessages() || plain.length === 0) return plain;
      if (isGroup) {
        // Sender keys (HCG2) when every member device can read them; the legacy
        // group key for groups with members who have not updated yet.
        return sealForGroup(plain, ownId);
      }
      if (peerUserId && token && _conversationId) {
        // HC2 only when every peer device supports it; never downgrade a chat
        // that already used it. Same code as a notification reply.
        return sealTextForChat({
          token,
          chatId: String(_conversationId),
          isGroup: false,
          localUserId: localUserIdStr,
          peerUserId,
          plain,
          ownId,
        });
      }
      return dmCryptoKey ? encryptMessagePayload(plain, dmCryptoKey) : plain;
    },
    [isGroup, sealForGroup, peerUserId, token, _conversationId, dmCryptoKey, localUserIdStr],
  );

  sealOutgoingRef.current = sealOutgoing;

  /** Which chat a file is for: decides whether it can go end-to-end encrypted. */
  const uploadChat = useCallback(
    () => ({ token: token ?? '', chatId: String(_conversationId ?? ''), isGroup: !!isGroup, localUserId: localUserIdStr, peerUserId }),
    [token, _conversationId, isGroup, localUserIdStr, peerUserId],
  );

  /**
   * The server refused on purpose (message request not accepted yet, blocked,
   * too fast). Say so, or it looks like an outage and the person keeps tapping
   * retry on something that cannot go.
   */
  const noteRefusal = useCallback(
    (id: string | number, refusal: NonNullable<Awaited<ReturnType<typeof sendHopenityChatMessageResult>>['refusal']>) => {
      const wait = slowModeWait(refusal.status, refusal.body);
      if (wait > 0) slowBlockedUntil.current = Date.now() + wait * 1000;
      const copy = sendRefusalCopy(refusal.status, refusal.body);
      // Announcement mode or mute: no retry can work, so say why on the bubble and lock the composer.
      const blocked = sendStateFromRefusal(refusal.status, refusal.body);
      if (blocked && copy) {
        updateMessage(id, { retryBlockedReason: copy });
        emitSendBlocked(String(_conversationId), blocked);
      }
      Toast.error(copy ?? sendRefusalText(refusal));
    },
    [updateMessage, _conversationId],
  );

  const deliverMessage = useCallback(
    (stamped: ExtendedMessage, replyToIdIn: string | number | null) => {
      if (!_conversationId || !token) return;
          const plain = String(stamped.text ?? '');
          // Messages reach the server in the order they were sent: each one is sealed straight
          // away but posted only after the one before it has been answered. Posted in parallel,
          // a later message sometimes got there first and the other person read them out of order.
          const before = sendChainRef.current;
          let release!: () => void;
          sendChainRef.current = new Promise<void>(r => { release = r; });
          void (async () => {
          try {
          if (!(await ensureRequestAccepted())) {
            updateMessage(stamped._id, { pending: false, failed: true });
            return;
          }
          const replyToId = await resolveReplyToId(replyToIdIn);
          const sealedWire = await sealOutgoing(plain, String(stamped._id));
          if (sealedWire == null) {
            updateMessage(stamped._id, { pending: false, failed: true });
            Toast.error('Could not send securely. Try again in a moment.');
            return;
          }
          const wire = sealedWire;
          await waitForTurn(before);
          await sendHopenityChatMessageResult(_conversationId, wire, token, activePage?.id ?? null, useV2Messages, replyToId, null, stamped._id)
            .then(({ message: res, refusal }) => {
              if (!res) {
                updateMessage(stamped._id, { pending: false, failed: true });
                if (refusal) noteRefusal(stamped._id, refusal);
                return;
              }

              const parsed = mapApiMessageToTimeline(
                res as Record<string, unknown>,
              );
              const resDict = res as Record<string, unknown>;
              const ackSender =
                extractMessageSenderId(resDict) ||
                String(res.senderId ?? resDict.sender_id ?? '').trim();
              const ackUid =
                ackSender !== ''
                  ? normalizeChatUserId(ackSender) || ackSender
                  : normalizeChatUserId(localUserIdStr) || localUserIdStr;
              const ackName =
                (res.sender as { name?: string } | undefined)?.name ??
                (typeof stamped.user?.name === 'string' ? stamped.user.name : user.name);
              // Key the plaintext by the SERVER id too: the list preview and a
              // later re-open look it up by that id, and the client id is gone.
              if (res.id != null && wire !== plain && plain) {
                cachePlaintext(String(res.id), plain, { chat: String(_conversationId) });
              }
              confirmMessage(stamped._id, {
                pending: false,
                _id: String(res.id ?? stamped._id),
                createdAt: res.createdAt ? new Date(res.createdAt) : stamped.createdAt,
                user: {
                  _id: ackUid,
                  name: typeof ackName === 'string' ? ackName : 'You',
                },
                ...(parsed.delivery ? { delivery: parsed.delivery } : {}),
              });
            })
            .catch(err => {
              console.error('[InboxProvider] send message error:', err);
              updateMessage(stamped._id, { pending: false, failed: true });
            });
          } catch {
            updateMessage(stamped._id, { pending: false, failed: true });
          } finally {
            await waitForTurn(before);
            release();
          }
          })();
    },
    [
      _conversationId,
      token,
      isGroup,
      localUserIdStr,
      peerUserId,
      resolveGroupKey,
      dmCryptoKey,
      activePage?.id,
      useV2Messages,
      updateMessage,
      confirmMessage,
      user.name,
      resolveReplyToId,
      sealOutgoing,
      noteRefusal,
    ],
  );

  const onSend = useCallback(
    (outgoing: ExtendedMessage[] = []) => {
      if (!outgoing.length) return;

      if (editingMessage) {
        const target = editingMessage;
        setEditingMessage(null);
        submitEdit(target, String(outgoing[0]?.text ?? ''));
        return;
      }

      if (_conversationId && localUserIdStr) {
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        callSocket.emitStopTyping(_conversationId, localUserIdStr);
      }

      const currentReplyTo = replyTo
        ? {
            _id: replyTo._id,
            text: replyTo.text ?? '',
            media: replyTo.media,
            user: replyTo.user,
          }
        : undefined;

      // Word effects: match on what I typed, animate here, and relay the emoji so
      // the other person sees the same burst without configuring the word.
      outgoing.forEach(msg => {
        const effect = effectForText(msg.text);
        if (effect) {
          playWordEffect(effect.emoji);
          if (_conversationId) {
            callSocket.emitWordEffect(_conversationId, effect.emoji, effect.word);
          }
        }
      });

      outgoing.forEach(msg => {
        const uid =
          normalizeChatUserId(msg.user?._id ?? user._id) || user._id;
        const stamped: ExtendedMessage = {
          ...msg,
          createdAt: msg.createdAt ?? new Date(),
          user: {
            ...msg.user,
            _id: uid,
            name:
              typeof msg.user?.name === 'string'
                ? msg.user.name
                : typeof user.name === 'string'
                  ? user.name
                  : 'You',
          },
          pending: true,
          replyTo: currentReplyTo,
        };

        appendMessage(stamped);
        updateConversationPreview(
          formatChatListPreview(
            {
              content: String(stamped.text ?? ''),
              senderId: localUserIdStr,
            },
            localUserIdStr,
          ),
          stamped.createdAt ?? new Date(),
        );

        if (_conversationId && token) {
          deliverMessage(stamped, currentReplyTo?._id ?? null);
        } else {
          setTimeout(() => updateMessage(stamped._id, { pending: false }), 800);
        }
      });

      dispatch(resetReplayTo());
    },
    [
      editingMessage,
      submitEdit,
      user._id,
      user.name,
      replyTo,
      appendMessage,
      updateMessage,
      confirmMessage,
      dispatch,
      _conversationId,
      token,
      updateConversationPreview,
      localUserIdStr,
      deliverMessage,
      groupCryptoKey,
      isGroup,
      playWordEffect,
    ],
  );

  // ─── Send voice ────────────────────────────────────────────────────────────

  const sendVoiceMessage = useCallback(
    async (audioPath: string, duration: number, retryOf?: ExtendedMessage) => {
      const msg: ExtendedMessage = retryOf ? restartedUpload(retryOf) : {
        _id: `voice_${Date.now()}`,
        text: '',
        createdAt: new Date(),
        user: { _id: user._id },
        media: {
          type: 'voice',
          localUri: audioPath,
          duration,
          uploading: true,
        },
        pending: true,
      };

      if (retryOf) updateMessage(msg._id, msg);
      else appendMessage(msg);
      updateConversationPreview(
        formatChatListPreview(
          {
            messageType: 'voice',
            durationSeconds: duration,
            senderId: localUserIdStr,
          },
          localUserIdStr,
        ),
        msg.createdAt ?? new Date(),
      );

      if (_conversationId && token) {
        try {
          const up = (await ensureRequestAccepted()) ? await uploadForChat(uploadChat(), audioPath, 'voice') : null;
          const remoteUri = up?.url;
          if (remoteUri) {
            // Stay `pending` until the server ack so the thread poll can still
            // recognise this bubble as the echo of the sent message.
            updateMessage(msg._id, {
              media: {
                ...msg.media!,
                remoteUri,
                uploading: false,
              },
            });
            // The link goes out exactly like text: same encryption, never a weaker one.
            const wire = await sealOutgoing(remoteUri, String(msg._id));
            if (wire == null || (up!.sealed && !isEndToEndWire(wire))) throw new Error('e2ee-downgrade-refused');
            const { message: sent, refusal } = await sendHopenityChatMessageResult(
              _conversationId,
              wire,
              token,
              activePage?.id ?? null,
              useV2Messages,
              null,
              null,
              msg._id,
            );
            if (!sent) {
              if (refusal) noteRefusal(msg._id, refusal);
              throw new Error('media-send-failed');
            }
            if (sent?.id) {
              // We cannot decrypt our own end-to-end message, so keep its link for later opens of the chat.
              if (wire !== remoteUri) cachePlaintext(String(sent.id), remoteUri, { chat: String(_conversationId) });
              const p = mapApiMessageToTimeline(
                sent as Record<string, unknown>,
              );
              const sDict = sent as Record<string, unknown>;
              const ackSender =
                extractMessageSenderId(sDict) ||
                String(sent.senderId ?? '').trim();
              const ackUid =
                ackSender !== ''
                  ? normalizeChatUserId(ackSender) || ackSender
                  : normalizeChatUserId(localUserIdStr) || localUserIdStr;
              const ackName =
                (sent.sender as { name?: string } | undefined)?.name ??
                (typeof user.name === 'string' ? user.name : 'You');
              confirmMessage(msg._id, {
                pending: false,
                _id: String(sent.id),
                createdAt: sent.createdAt ? new Date(sent.createdAt) : msg.createdAt,
                user: { _id: ackUid, name: ackName },
                ...(p.delivery ? { delivery: p.delivery } : {}),
              });
            } else {
              updateMessage(msg._id, { pending: false });
            }
            return;
          }
        } catch (err) {
          console.error('[InboxProvider] voice upload error:', err);
        }
      }

      updateMessage(msg._id, {
        media: { ...msg.media!, uploading: false, error: true },
        pending: false,
        failed: true,
      });
    },
    [
      user._id,
      user.name,
      appendMessage,
      updateMessage,
      confirmMessage,
      updateConversationPreview,
      _conversationId,
      token,
      localUserIdStr,
      shouldEncryptOutgoing,
      dmCryptoKey,
      groupCryptoKey,
      isGroup,
      peerUserId,
      activePage?.id,
      useV2Messages,
      ensureRequestAccepted,
      noteRefusal,
    ],
  );

  // ─── Send media (image / video) ────────────────────────────────────────────

  const newMediaMessage = useCallback(
    (localUri: string, mediaType: 'image' | 'video', thumbnail?: string): ExtendedMessage => ({
      _id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: '',
      createdAt: new Date(),
      user: { _id: user._id },
      media: { type: mediaType, localUri, thumbnail, uploading: true },
      pending: true,
    }),
    [user._id],
  );

  const sendMediaMessage = useCallback(
    async (
      localUri: string,
      mediaType: 'image' | 'video',
      thumbnail?: string,
      /** Re-send this failed bubble in place rather than adding one. */
      retryOf?: ExtendedMessage,
      onFailed?: (id: string) => void,
      /** A bubble queueMedia already put in the thread (multi-send): use it instead of adding one. */
      queued?: ExtendedMessage,
      /**
       * Multi-send: `prepared` is this video's compression, started while the item
       * before it uploaded; `onCompressed` fires once this item is ready to upload,
       * so the next video can start compressing during this upload.
       */
      pipeline?: { prepared?: Promise<PreparedChatVideo | null>; onCompressed?: () => void },
    ): Promise<'sent' | 'failed' | 'cancelled'> => {
      const msg: ExtendedMessage = queued ?? (retryOf ? restartedUpload(retryOf) : newMediaMessage(localUri, mediaType, thumbnail));

      if (queued) {
        // Cancelled while it waited its turn: its bubble is already gone.
        if (!getUploadSignal(String(queued._id))) return 'cancelled';
      } else if (retryOf) updateMessage(msg._id, msg);
      else appendMessage(msg);
      const uploadId = String(msg._id);
      const signal = queued ? getUploadSignal(uploadId)! : startUpload(uploadId);
      // A cancelled first send disappears; a cancelled retry goes back to "Not sent".
      const cancelled = () => {
        if (retryOf) {
          updateMessage(msg._id, { media: { ...msg.media!, uploading: false, error: true }, pending: false, failed: true });
        } else {
          deleteMessage(msg._id);
        }
        return 'cancelled' as const;
      };
      // The chat list only changes once the upload is through, so a cancelled send leaves no trace.
      const previewSent = () =>
        updateConversationPreview(
          formatChatListPreview(
            {
              content:
                mediaType === 'image'
                  ? 'https://x/p.jpg'
                  : 'https://x/v.mp4',
              senderId: localUserIdStr,
            },
            localUserIdStr,
          ),
          msg.createdAt ?? new Date(),
        );

      if (_conversationId && token) {
        try {
          // Videos are compressed on the phone first (the server stores them as
          // sent): the ring shows compression to 60%, then the upload.
          let uploadUri = localUri;
          const videoShare = mediaType === 'video' ? CHAT_VIDEO_COMPRESS_SHARE : 0;
          if (mediaType === 'video') {
            const prepared =
              (await pipeline?.prepared) ??
              (await prepareChatVideo(localUri, {
                signal,
                onProgress: f => setUploadProgress(uploadId, f * videoShare),
              }));
            if (prepared.status === 'cancelled' || signal.aborted) return cancelled();
            if (prepared.status === 'too_large') {
              // Retrying can't help, so no "Not sent" bubble: it goes, like a cancel.
              Toast.error(`That video is too long to send. Videos can be up to 50 MB, about ${MAX_CHAT_VIDEO_MINUTES} minutes.`);
              finishUpload(uploadId);
              return cancelled();
            }
            uploadUri = prepared.uri;
          }
          pipeline?.onCompressed?.();
          const up = (await ensureRequestAccepted())
            ? await uploadForChat(uploadChat(), uploadUri, mediaType, {
                signal,
                onProgress: f => setUploadProgress(uploadId, videoShare + f * (1 - videoShare)),
              })
            : null;
          const remoteUri = up?.url;
          if (signal.aborted) return cancelled();
          finishUpload(uploadId);
          if (remoteUri) {
            previewSent();
            // Stay `pending` until the server ack so the thread poll can still
            // recognise this bubble as the echo of the sent message.
            updateMessage(msg._id, {
              media: {
                ...msg.media!,
                remoteUri,
                url: remoteUri,
                uploading: false,
              },
            });
            // The link goes out exactly like text: same encryption, never a weaker one.
            const wire = await sealOutgoing(remoteUri, String(msg._id));
            if (wire == null || (up!.sealed && !isEndToEndWire(wire))) throw new Error('e2ee-downgrade-refused');
            const { message: sent, refusal } = await sendHopenityChatMessageResult(
              _conversationId,
              wire,
              token,
              activePage?.id ?? null,
              useV2Messages,
              null,
              null,
              msg._id,
            );
            if (!sent) {
              if (refusal) noteRefusal(msg._id, refusal);
              throw new Error('media-send-failed');
            }
            if (sent?.id) {
              // We cannot decrypt our own end-to-end message, so keep its link for later opens of the chat.
              if (wire !== remoteUri) cachePlaintext(String(sent.id), remoteUri, { chat: String(_conversationId) });
              const p = mapApiMessageToTimeline(
                sent as Record<string, unknown>,
              );
              const sDict = sent as Record<string, unknown>;
              const ackSender =
                extractMessageSenderId(sDict) ||
                String(sent.senderId ?? '').trim();
              const ackUid =
                ackSender !== ''
                  ? normalizeChatUserId(ackSender) || ackSender
                  : normalizeChatUserId(localUserIdStr) || localUserIdStr;
              const ackName =
                (sent.sender as { name?: string } | undefined)?.name ??
                (typeof user.name === 'string' ? user.name : 'You');
              confirmMessage(msg._id, {
                pending: false,
                _id: String(sent.id),
                createdAt: sent.createdAt ? new Date(sent.createdAt) : msg.createdAt,
                user: { _id: ackUid, name: ackName },
                ...(p.delivery ? { delivery: p.delivery } : {}),
              });
            } else {
              updateMessage(msg._id, { pending: false });
            }
            return 'sent';
          }
        } catch (err) {
          console.error('[InboxProvider] media upload error:', err);
        }
      }

      if (signal.aborted) return cancelled();
      finishUpload(uploadId);
      updateMessage(msg._id, {
        media: { ...msg.media!, uploading: false, error: true },
        pending: false,
        failed: true,
      });
      onFailed?.(uploadId);
      return 'failed';
    },
    [
      user._id,
      user.name,
      appendMessage,
      updateMessage,
      deleteMessage,
      confirmMessage,
      updateConversationPreview,
      _conversationId,
      token,
      localUserIdStr,
      shouldEncryptOutgoing,
      dmCryptoKey,
      groupCryptoKey,
      isGroup,
      peerUserId,
      activePage?.id,
      useV2Messages,
      ensureRequestAccepted,
      noteRefusal,
      newMediaMessage,
    ],
  );

  // ─── Reaction ──────────────────────────────────────────────────────────────

  const handleReact = useCallback(
    (emoji: string, message: IMessage) => {
      if (needsAcceptanceRef.current) {
        Toast.info('Accept the request to react.');
        return;
      }
      const msg = message as ExtendedMessage;
      if (msg.deleted || msg.pending || msg.failed) return;
      const existing = msg.reactions ?? [];
      const uid = String(user._id);
      const mine = existing.find(r => r.userId === uid);

      // One reaction per person (matches the server): same emoji toggles off,
      // a different emoji replaces theirs.
      const others = existing.filter(r => r.userId !== uid);
      const updated =
        mine && mine.emoji === emoji
          ? others
          : [
              ...others,
              {
                emoji,
                userId: uid,
                userName: typeof user.name === 'string' ? user.name : 'You',
              },
            ];

      updateMessage(msg._id, { reactions: updated });

      if (!token) return;
      void reactToMessage(msg._id, emoji, token, useV2Messages).then(ok => {
        if (ok) return;
        // Roll back so the UI doesn't claim a reaction the server rejected.
        updateMessage(msg._id, { reactions: existing });
      });
    },
    [user._id, user.name, updateMessage, token, useV2Messages],
  );

  // ─── Reply ─────────────────────────────────────────────────────────────────

  const handleReply = useCallback(
    (message: IMessage) => {
      const msg = message as ExtendedMessage;
      // The message list normally holds already-decrypted text, but if the
      // group/DM key hadn't resolved yet when this particular message was
      // mapped, `.text` can still be raw ciphertext. Since the reply preview
      // snapshots `.text` once into redux (it isn't reactive to later
      // retro-decrypt passes), a stale snapshot would show ciphertext
      // forever — so re-attempt decryption right here with whatever key is
      // available now, on the way in.
      let text = msg.text ?? '';
      if (text.startsWith('HC1:')) {
        const attempt = dmCryptoKey ? maybeDecryptContent(text, dmCryptoKey) : text;
        text = attempt === text ? QUOTE_UNREADABLE_TEXT : attempt;
      } else if (text.startsWith('HCG1:')) {
        const attempt = groupCryptoKey ? maybeDecryptGroupContent(text, groupCryptoKey) : text;
        text = attempt === text ? QUOTE_UNREADABLE_TEXT : attempt;
      } else if (isDecryptPlaceholder(text)) {
        text = QUOTE_UNREADABLE_TEXT;
      }
      setEditingMessage(null);
      dispatch(
        setReplayTo({
          _id: msg._id,
          text,
          media: msg.media,
          user: msg.user,
          createdAt: new Date(msg.createdAt as Date).toISOString(),
        }),
      );
    },
    [dispatch, dmCryptoKey, groupCryptoKey],
  );

  const clearReply = useCallback(() => {
    dispatch(resetReplayTo());
  }, [dispatch]);

  // ─── Report ────────────────────────────────────────────────────────────────

  /** What the reporter can see right now, to attach to a report (with consent). */
  const reportTranscript = useCallback(
    () =>
      buildReportMessages(allMessagesRef.current, {
        timer: disappearingTimer,
        fallbackName: isGroup ? undefined : threadIntroPeer?.name,
      }),
    [disappearingTimer, isGroup, threadIntroPeer],
  );

  // ─── Delete ────────────────────────────────────────────────────────────────

  const handleDelete = useCallback(
    (message: IMessage) => {
      const msg = message as ExtendedMessage;
      const isMine = String(msg.user?._id ?? '') === String(localUserIdStr ?? '');
      // No time limit: the sender can delete for everyone at any time.
      const canDeleteForEveryone = isMine && !msg.deleted && !msg.pending && !msg.failed;
      const id = String(message._id);

      // Never reached the server: nothing to delete there, just drop it.
      if (msg.failed) {
        deleteMessage(id);
        return;
      }

      const deleteForMe = async () => {
        const prevList = [...allMessagesRef.current];
        deleteMessage(id);
        const { ok, error } = await deleteHopenityChatMessage(id, token, {
          scope: 'me',
          v2: useV2Messages,
        });
        if (!ok) {
          Dialog.alert('Could not delete', error ?? 'Please try again.');
          // Put it back: the server still has it visible.
          setAllMessages(prevList);
        } else if (_conversationId) {
          removeFromIndex(String(_conversationId), [id]);
        }
      };

      const deleteForEveryone = async () => {
        const before = { text: msg.text, media: msg.media, reactions: msg.reactions };
        // Optimistic tombstone — both sides then show "This message was deleted".
        updateMessage(id, { deleted: true, text: DELETED_TEXT, media: undefined, reactions: [] });
        const { ok, error } = await deleteHopenityChatMessage(id, token, {
          scope: 'everyone',
          v2: useV2Messages,
        });
        if (!ok) {
          updateMessage(id, { deleted: false, ...before });
          Dialog.alert('Could not delete', error ?? 'Please try again.');
        } else {
          DeviceEventEmitter.emit(RELOAD_CHAT_LIST_EVENT);
        }
      };

      const buttons: Array<{ text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }> = [];
      // Someone else's message: report it (and offer to block). App Review 1.2.
      const senderId = String(msg.user?._id ?? '');
      if (!isMine && senderId && !msg.system) {
        buttons.push({
          text: 'Report message',
          style: 'destructive',
          onPress: () =>
            reportUserFlow({
              token,
              userId: isGroup ? senderId : peerUserId ?? senderId,
              name: typeof msg.user?.name === 'string' && msg.user.name ? msg.user.name : 'this person',
              message: { id, text: typeof msg.text === 'string' ? msg.text.slice(0, 500) : null },
              chatId: isGroup ? null : _conversationId,
              useV2: useV2Messages,
              messages: reportTranscript(),
            }),
        });
      }
      if (canDeleteForEveryone) {
        // The more destructive choice is the red one; "for me" stays neutral.
        buttons.push({ text: 'Delete for everyone', style: 'destructive', onPress: deleteForEveryone });
      }
      buttons.push({ text: 'Delete for me', onPress: deleteForMe });
      buttons.push({ text: 'Cancel', style: 'cancel' });
      Dialog.alert(
        isMine ? 'Delete message?' : 'Message',
        canDeleteForEveryone
          ? isGroup
            ? 'Delete for everyone removes it for all members. Delete for me only removes it from your view.'
            : 'Delete for everyone removes it for both of you. Delete for me only removes it from your view.'
          : isMine
            ? 'This removes the message from your view only.'
            : 'Report it to our team, or remove it from your view.',
        buttons,
      );
    },
    [deleteMessage, updateMessage, token, localUserIdStr, useV2Messages, threadIntroPeer, isGroup, peerUserId, _conversationId, reportTranscript],
  );

  const handleReport = useCallback(
    (message: IMessage) => {
      const msg = message as ExtendedMessage;
      const senderId = String(msg.user?._id ?? '');
      if (!senderId || senderId === String(localUserIdStr ?? '')) return;
      reportUserFlow({
        token,
        userId: isGroup ? senderId : peerUserId ?? senderId,
        name: typeof msg.user?.name === 'string' && msg.user.name ? msg.user.name : 'this person',
        message: { id: String(message._id), text: typeof msg.text === 'string' ? msg.text.slice(0, 500) : null },
        chatId: isGroup ? null : _conversationId,
        useV2: useV2Messages,
        messages: reportTranscript(),
      });
    },
    [token, isGroup, peerUserId, localUserIdStr, _conversationId, useV2Messages, reportTranscript],
  );

  // ─── Edit ──────────────────────────────────────────────────────────────────

  const canEditMessage = useCallback(
    (message: IMessage) => {
      const msg = message as ExtendedMessage;
      const isMine = String(msg.user?._id ?? '') === String(localUserIdStr ?? '');
      const isPlainText =
        !msg.media &&
        msg.kind !== 'file' &&
        !parseDocumentWire(msg.text) &&
        !wireLabel(msg.text) &&
        !msg.threadIntro &&
        !msg.donationRequest &&
        (msg.messageKind == null || msg.messageKind === 'text') &&
        msg.kind !== 'location_live';
      return isMine && isPlainText && isWithinEditWindow(msg.createdAt) && !msg.deleted && !msg.pending && !msg.failed && !!msg.text;
    },
    [localUserIdStr],
  );

  const handleEdit = useCallback(
    (message: IMessage) => {
      if (!canEditMessage(message)) return;
      const msg = message as ExtendedMessage;
      dispatch(resetReplayTo());
      setEditingMessage(msg);
      // Prefill the composer with the current text (GiftedChat syncs `text` prop into its state).
      setInitialText(msg.text ?? '');
    },
    [canEditMessage, dispatch],
  );

  const cancelEdit = useCallback(() => {
    setEditingMessage(null);
  }, []);

  // ─── Forward ───────────────────────────────────────────────────────────────

  const handleForward = useCallback((message: IMessage) => {
    setForwardingMessage(message as ExtendedMessage);
  }, []);

  // ─── Scroll to reply ───────────────────────────────────────────────────────

  const scrollToMessageFnRef = useRef<((id: string | number) => void) | null>(null);

  const registerScrollToMessage = useCallback(
    (fn: (id: string | number) => void) => {
      scrollToMessageFnRef.current = fn;
    },
    [],
  );

  const handlePressReplyPreview = useCallback((messageId: string | number) => {
    scrollToMessageFnRef.current?.(messageId);
  }, []);

  const [pickedMedia, setPickedMedia] = useState<PickedMedia[] | null>(null);
  useEffect(clearOldTrims, []);

  // ─── Camera ────────────────────────────────────────────────────────────────

/**
 * The picker hands videos over at their original size (`videoQuality` only
 * affects camera recording). `sendMediaMessage` compresses them on the phone
 * with `prepareChatVideo` to fit 50 MB before uploading.
 */
const VIDEO_EXTENSIONS =
  /\.(mp4|mov|m4v|3gp|3g2|mkv|webm|avi|wmv|flv|mpeg|mpg|ts|ogv|qt)(\?|$)/i;

/**
 * Is this picked asset a video?
 *
 * `asset.type` alone is NOT reliable and relying on it is what broke video
 * sending. react-native-image-picker copies a picked video to app storage and
 * then derives its `type` via Android's `getMimeTypeFromExtension`, which
 * returns null for plenty of ordinary paths (unrecognised or upper-case
 * extension, characters that trip `getFileExtensionFromUrl`). With `type` null,
 * `type?.startsWith('video')` is false, so the clip took the IMAGE branch and
 * was uploaded as `image/jpeg` named `.jpg` — the server stored a "photo" that
 * was really an MP4, and the bubble rendered as a broken image.
 *
 * So we corroborate with two things the picker fills in independently:
 * the file extension, and `duration` — which is present ONLY on
 * `getVideoResponseMap`, never on an image asset.
 */
function isVideoAsset(asset: {
  type?: string | null;
  uri?: string | null;
  fileName?: string | null;
  duration?: number | null;
}): boolean {
  if (asset.type?.toLowerCase().startsWith('video')) return true;
  if (typeof asset.duration === 'number' && asset.duration > 0) return true;
  const name = asset.fileName ?? asset.uri ?? '';
  return VIDEO_EXTENSIONS.test(name);
}

  const handleCameraPress = useCallback(async () => {
    const ok = await checkCameraPermission();
    if (!ok) return;

    launchCamera(
      {
        mediaType: 'mixed' as MediaType,
        // Recorded at full quality; prepareChatVideo compresses it once, before upload.
        videoQuality: 'high',
        quality: 0.8,
        // Downscale before upload. Without a cap a 12MP camera photo goes up at
        // full resolution (4–8 MB), which is why sending an image felt slow;
        // the picker resizes natively, so this costs nothing on-device.
        maxWidth: 1600,
        maxHeight: 1600,
      },
      async response => {
        if (response.didCancel || reportPickerError('camera', response)) return;
        const asset = response.assets?.[0];
        if (!asset?.uri) return;
        const isVideo = isVideoAsset(asset);
        setPickedMedia([{ uri: asset.uri, type: isVideo ? 'video' : 'image' }]);
      },
    );
  }, []);

  // ─── Gallery ───────────────────────────────────────────────────────────────

  const handleGalleryPress = useCallback(async () => {
    launchImageLibrary(
      {
        mediaType: 'mixed' as MediaType,
        selectionLimit: 10,   // up to 10 at once (WhatsApp-style)
        quality: 0.8,
        videoQuality: 'high', // compressed once by prepareChatVideo before upload
        // Same cap as the camera path — gallery originals are just as large.
        maxWidth: 1600,
        maxHeight: 1600,
      },
      async response => {
        if (response.didCancel || reportPickerError('photos', response)) return;
        const assets = response.assets ?? [];
        if (assets.length === 0) return;
        const picked: PickedMedia[] = [];
        for (const asset of assets) {
          if (!asset?.uri) continue;
          const isVideo = isVideoAsset(asset);
          picked.push({ uri: asset.uri, type: isVideo ? 'video' : 'image' });
        }
        if (picked.length > 0) setPickedMedia(picked);
      },
    );
  }, []);

  // ─── Preview, then send ────────────────────────────────────────────────────

  const cancelPickedMedia = useCallback(() => setPickedMedia(null), []);

  /** Captions of batches that had a failed item, keyed by that item's message id. */
  const heldCaptions = useRef<Map<string, HeldCaption>>(new Map());

  // The caption goes as an ordinary text message after the media, so the
  // upload and message payloads stay what older app versions understand.
  const sendCaption = useCallback(
    (held: HeldCaption) => {
      const msg: ExtendedMessage = {
        _id: `caption_${Date.now()}`,
        text: held.text,
        createdAt: new Date(),
        user: { _id: user._id, name: typeof user.name === 'string' ? user.name : 'You' },
        pending: true,
      };
      held.messageId = String(msg._id);
      appendMessage(msg);
      updateConversationPreview(
        formatChatListPreview({ content: held.text, senderId: localUserIdStr }, localUserIdStr),
        msg.createdAt as Date,
      );
      if (_conversationId && token) deliverMessage(msg, null);
    },
    [user._id, user.name, appendMessage, updateConversationPreview, localUserIdStr, _conversationId, token, deliverMessage],
  );

  const sendPickedMedia = useCallback(
    async (items: PickedMedia[], caption: string) => {
      setPickedMedia(null);
      const held: HeldCaption | null = caption ? { text: caption } : null;
      // Held as soon as an item fails, so a retry made while the rest upload still finds it.
      const hold = held ? (id: string) => heldCaptions.current.set(id, held) : undefined;
      // Sequential on purpose: ten parallel multipart POSTs on a mobile uplink
      // slow each other into timeouts, and one at a time keeps the order.
      // Every bubble shows at once with its own ring and X (like WhatsApp), then
      // each is compressed and uploaded in turn. A cancel while waiting removes it.
      const queue = items.map(item => {
        const msg = newMediaMessage(item.uri, item.type);
        appendMessage(msg);
        const signal = startUpload(String(msg._id));
        let started = false;
        signal.addEventListener('abort', () => {
          if (!started) deleteMessage(msg._id);
        });
        return { item, msg, start: () => (started = true) };
      });
      // While one item uploads, the next video in line is compressed (one ahead,
      // so only one encode runs at a time — the phone has one hardware encoder
      // and low-end Android can't take two). Its ring shows the compression.
      const prepared = new Map<number, Promise<PreparedChatVideo | null>>();
      const compressAhead = (after: number) => {
        const j = queue.findIndex((q, k) => k > after && q.item.type === 'video');
        if (j < 0 || prepared.has(j)) return;
        const id = String(queue[j].msg._id);
        const signal = getUploadSignal(id);
        if (!signal) return; // cancelled while waiting
        prepared.set(
          j,
          prepareChatVideo(queue[j].item.uri, {
            signal,
            onProgress: f => setUploadProgress(id, f * CHAT_VIDEO_COMPRESS_SHARE),
          }).catch(() => null), // its own turn compresses again
        );
      };
      const results: string[] = [];
      for (const [i, { item, msg, start }] of queue.entries()) {
        start();
        results.push(
          await sendMediaMessage(item.uri, item.type, undefined, undefined, hold, msg, {
            prepared: prepared.get(i),
            onCompressed: () => compressAhead(i),
          }),
        );
      }
      // If nothing went out the caption waits on the failed bubble and follows its retry.
      if (held && !held.messageId && results.includes('sent')) sendCaption(held);
    },
    [sendMediaMessage, sendCaption, newMediaMessage, appendMessage, deleteMessage],
  );

  // ─── Documents: pick, preview, send ────────────────────────────────────────

  const [pickedDocument, setPickedDocument] = useState<PickedDocument | null>(null);

  const handleDocumentPress = useCallback(async () => {
    const result = await pickDocument();
    if (result.status === 'picked') setPickedDocument(result.document);
    else if (result.status === 'rejected') Toast.error(translations[getAppLanguage()][DOCUMENT_REJECTIONS[result.reason]]);
  }, []);

  const cancelPickedDocument = useCallback(() => setPickedDocument(null), []);

  /** Uploads like a photo, then sends the file's URL as an ordinary sealed message. */
  const sendDocumentMessage = useCallback(
    async (doc: PickedDocument, retryOf?: ExtendedMessage, onFailed?: (id: string) => void): Promise<'sent' | 'failed' | 'cancelled'> => {
      const meta = { name: doc.name, size: doc.size, mime: doc.mime, localUri: doc.uri };
      const msg: ExtendedMessage = {
        ...(retryOf ?? { _id: `doc_${Date.now()}`, createdAt: new Date(), user: { _id: user._id } }),
        text: typedKindLabel('file', meta),
        messageKind: 'text',
        kind: 'file',
        kindMeta: { ...meta, uploading: true },
        pending: true,
        failed: false,
      };
      if (retryOf) updateMessage(msg._id, msg);
      else appendMessage(msg);
      const uploadId = String(msg._id);
      const signal = startUpload(uploadId);
      const cancelled = () => {
        if (retryOf) updateMessage(msg._id, { kindMeta: meta, pending: false, failed: true });
        else deleteMessage(msg._id);
        return 'cancelled' as const;
      };
      // Why the server's scan said no, if it did.
      let scanRefusal: string | undefined;

      if (_conversationId && token) {
        try {
          const up = (await ensureRequestAccepted())
            ? await uploadForChat(uploadChat(), doc.uri, 'file', {
                signal,
                onProgress: f => setUploadProgress(uploadId, f),
                // The real name stays inside the encrypted message.
                fileName: `document.${extensionOfName(doc.name)}`,
                mimeType: doc.mime,
                onRefused: r => {
                  scanRefusal = r.reason;
                },
              })
            : null;
          const url = up?.url;
          if (signal.aborted) return cancelled();
          finishUpload(uploadId);
          if (url) {
            const wire = buildDocumentWire(url, doc.name, doc.size);
            updateMessage(msg._id, { kindMeta: { ...meta, url, wire } });
            const sealed = await sealOutgoing(wire, uploadId);
            if (sealed == null || (up!.sealed && !isEndToEndWire(sealed))) throw new Error('e2ee-downgrade-refused');
            const { message: sent, refusal } = await sendHopenityChatMessageResult(
              _conversationId,
              sealed,
              token,
              activePage?.id ?? null,
              useV2Messages,
              null,
              null,
              msg._id,
            );
            if (!sent) {
              if (refusal) noteRefusal(msg._id, refusal);
              throw new Error('document-send-failed');
            }
            updateConversationPreview(
              formatChatListPreview({ content: wire, senderId: localUserIdStr }, localUserIdStr),
              msg.createdAt as Date,
            );
            if (sent.id != null && sealed !== wire) cachePlaintext(String(sent.id), wire, { chat: String(_conversationId) });
            const parsed = mapApiMessageToTimeline(sent as Record<string, unknown>);
            const ackSender =
              extractMessageSenderId(sent as Record<string, unknown>) || String(sent.senderId ?? '').trim();
            confirmMessage(msg._id, {
              pending: false,
              _id: String(sent.id ?? msg._id),
              createdAt: sent.createdAt ? new Date(sent.createdAt) : msg.createdAt,
              user: { _id: ackSender ? normalizeChatUserId(ackSender) || ackSender : localUserIdStr },
              ...(parsed.delivery ? { delivery: parsed.delivery } : {}),
            });
            return 'sent';
          }
        } catch (err) {
          console.error('[InboxProvider] document send error:', err);
        }
      }

      if (signal.aborted) return cancelled();
      finishUpload(uploadId);
      const copy = translations[getAppLanguage()];
      // A file the scan blocked can never go: the bubble says why and offers no retry.
      const harmful = scanRefusal === 'MALWARE_DETECTED';
      updateMessage(msg._id, {
        kindMeta: meta,
        pending: false,
        failed: true,
        ...(harmful ? { retryBlockedReason: copy.doc_blocked } : {}),
      });
      if (harmful) Toast.error(copy.doc_blocked);
      else if (scanRefusal === 'SCAN_UNAVAILABLE') Toast.error(copy.doc_scan_unavailable);
      onFailed?.(uploadId);
      return 'failed';
    },
    [
      user._id,
      appendMessage,
      updateMessage,
      deleteMessage,
      confirmMessage,
      updateConversationPreview,
      _conversationId,
      token,
      localUserIdStr,
      sealOutgoing,
      activePage?.id,
      useV2Messages,
      ensureRequestAccepted,
      noteRefusal,
    ],
  );

  const sendPickedDocument = useCallback(
    async (doc: PickedDocument, caption: string) => {
      setPickedDocument(null);
      const held: HeldCaption | null = caption ? { text: caption } : null;
      const hold = held ? (id: string) => heldCaptions.current.set(id, held) : undefined;
      if ((await sendDocumentMessage(doc, undefined, hold)) === 'sent' && held) sendCaption(held);
    },
    [sendDocumentMessage, sendCaption],
  );

  // ─── Retry / discard a failed bubble ───────────────────────────────────────

  const retryingIds = useRef<Set<string>>(new Set());

  /** Tap-to-retry for a bubble that failed to send. */
  const retryMessage = useCallback(
    (message: IMessage) => {
      const msg = message as ExtendedMessage;
      if (!msg.failed) return;
      if (msg.retryBlockedReason) {
        Toast.error(msg.retryBlockedReason);
        return;
      }
      const waitMs = slowBlockedUntil.current - Date.now();
      if (waitMs > 0) {
        Toast.error(`Slow mode: wait ${Math.ceil(waitMs / 1000)} second${waitMs > 1000 ? 's' : ''}`);
        return;
      }
      const plan = retryPlan(msg);
      if (plan.kind === 'text') {
        updateMessage(msg._id, { pending: true, failed: false });
        deliverMessage(msg, msg.replyTo?._id ?? null);
        return;
      }
      const id = String(msg._id);
      if (retryingIds.current.has(id)) return;
      retryingIds.current.add(id);
      void (async () => {
        try {
          if (plan.kind === 'missing' || !(await localFileExists(plan.uri, RNFS))) {
            Toast.error('This file is no longer on your phone. Delete the message and attach it again.');
            return;
          }
          // The bubble may have been deleted or delivered while the file was checked.
          if (!allMessagesRef.current.some(m => String(m._id) === id && m.failed)) return;
          if (plan.kind === 'voice') {
            await sendVoiceMessage(plan.uri, msg.media?.duration ?? 0, msg);
            return;
          }
          const sent =
            plan.kind === 'document'
              ? await sendDocumentMessage({ uri: plan.uri, name: plan.name, size: plan.size, mime: plan.mime }, msg)
              : await sendMediaMessage(plan.uri, plan.type, msg.media?.thumbnail, msg);
          if (sent !== 'sent') return;
          const held = heldCaptions.current.get(id);
          if (!held) return;
          heldCaptions.current.delete(id);
          const step = captionStep(held, allMessagesRef.current);
          if (step === 'send') sendCaption(held);
          else if (step === 'retry') {
            const failed = allMessagesRef.current.find(m => String(m._id) === held.messageId);
            if (failed) {
              updateMessage(failed._id, { pending: true, failed: false });
              deliverMessage(failed, null);
            }
          }
        } finally {
          retryingIds.current.delete(id);
        }
      })();
    },
    [updateMessage, deliverMessage, sendMediaMessage, sendVoiceMessage, sendDocumentMessage, sendCaption],
  );

  /** Delete-message on the failed sheet: the server never had it. */
  const discardMessage = useCallback(
    (message: IMessage) => {
      const msg = message as ExtendedMessage;
      if (!msg.failed) return;
      const id = String(msg._id);
      const held = heldCaptions.current.get(id);
      heldCaptions.current.delete(id);
      // The last bubble holding an unsent caption: give the words back instead of dropping them.
      if (held && !held.messageId && ![...heldCaptions.current.values()].includes(held)) {
        setInitialText(held.text);
      }
      deleteMessage(msg._id);
    },
    [deleteMessage],
  );

  // ─── Seller product share sheet ────────────────────────────────────────────

  const [sellerSheetVisible, setSellerSheetVisible] = useState(false);
  const openSellerSheet = useCallback(() => setSellerSheetVisible(true), []);
  const closeSellerSheet = useCallback(() => setSellerSheetVisible(false), []);

  // ─── Voice recording lifecycle ─────────────────────────────────────────────

  const handleVoiceRecordingStart = useCallback(async () => {
    const ok = await checkMicrophonePermission();
    if (!ok) return;
    setIsRecording(true);
    animateInput(1);
  }, [animateInput]);

  const handleVoiceRecordingComplete = useCallback(
    (path: string, duration: number) => {
      setIsRecording(false);
      animateInput(0);
      sendVoiceMessage(path, duration);
    },
    [animateInput, sendVoiceMessage],
  );

  const handleVoiceRecordingCancel = useCallback(() => {
    setIsRecording(false);
    animateInput(0);
  }, [animateInput]);

  // ── Long press → open tray
  const handleLongPress: HandleLongPress = useCallback(
    (setReactionTrayStyle, openTray, isRight) => {
      swipeRef.current?.close();
      wrapRef.current?.measure((_x, _y, w, h, pageX, pageY) => {
        const trayStyle = {
          top: pageY - 68,
          ...(isRight
            ? { right: Math.max(10, CHAT_SCREEN_WIDTH - pageX - w) }
            : { left: Math.max(10, pageX) }),
        };
        setReactionTrayStyle(trayStyle);
        openTray();
      });
    },
    [],
  );

  const mentionCandidates = useMemo(
    () =>
      isGroup
        ? groupMembers.filter(m => normalizeChatUserId(m.userId) !== localUserIdStr)
        : [],
    [isGroup, groupMembers, localUserIdStr],
  );

  const value = useMemo(
    () => ({
      sealOutgoing,
      /** Live location lives on v2 threads only; a v1 chat id could name someone else's thread. */
      isOldChat: !useV2Messages,
      refreshMessages: pollMessagesNow,
      // State
      mentionCandidates,
      messages: messagesForUi,
      setText,
      initialText,
      setInitialText,
      user,
      insets,
      width,
      refreshTrigger,
      isRecording,
      inputAnimation,
      loadingMore,
      loadingFirstPage,
      historyReady,
      hasMore,
      replyTo,
      peerIsTyping,
      typingUsers,
      wordEffect,
  
      // Message CRUD
      onSend,
      retryMessage,
      discardMessage,
      peerName: threadIntroPeer?.name,
      loadEarlier,
      updateMessage,
      deleteMessage,
  
      // Actions
      handleReact,
      handleReply,
      clearReply,
      handleDelete,
      canEditMessage,
      handleEdit,
      cancelEdit,
      editingMessage,
      handleForward,
      handleReport,
      forwardingMessage,
      clearForwarding,
      handlePressReplyPreview,
      handleLongPress,
  
      // Media
      handleCameraPress,
      handleGalleryPress,
      handleDocumentPress,
      sellerSheetVisible,
      openSellerSheet,
      closeSellerSheet,
  
      // Voice
      handleVoiceRecordingStart,
      handleVoiceRecordingComplete,
      handleVoiceRecordingCancel,
  
      reactionEmojiRow,
      quickReaction,
      changeQuickReaction,
      conversationId: _conversationId,
  
      isEncrypted: shouldEncryptOutgoing,
  
      registerScrollToMessage,
  
      // refs
      wrapRef,
      swipeRef,}),
    [
      sealOutgoing,
      useV2Messages,
      pollMessagesNow,
      messagesForUi,
      setText,
      initialText,
      setInitialText,
      user,
      insets,
      width,
      refreshTrigger,
      isRecording,
      inputAnimation,
      loadingMore,
      loadingFirstPage,
      historyReady,
      hasMore,
      replyTo,
      peerIsTyping,
      typingUsers,
      wordEffect,
      onSend,
      retryMessage,
      discardMessage,
      threadIntroPeer?.name,
      loadEarlier,
      updateMessage,
      deleteMessage,
      handleReact,
      handleReply,
      clearReply,
      handleDelete,
      canEditMessage,
      handleEdit,
      cancelEdit,
      editingMessage,
      handleForward,
      handleReport,
      forwardingMessage,
      clearForwarding,
      handlePressReplyPreview,
      handleLongPress,
      handleCameraPress,
      handleGalleryPress,
      handleDocumentPress,
      sellerSheetVisible,
      openSellerSheet,
      closeSellerSheet,
      handleVoiceRecordingStart,
      handleVoiceRecordingComplete,
      handleVoiceRecordingCancel,
      reactionEmojiRow,
      quickReaction,
      changeQuickReaction,
      _conversationId,
      shouldEncryptOutgoing,
      registerScrollToMessage,
      wrapRef,
      swipeRef,
      mentionCandidates,
    ],
  );

  const latestValueRef = useRef(value);
  latestValueRef.current = value;
  // One viewer for the whole chat. Its list follows the chat, so a deleted photo leaves it at once.
  const [openedMedia, setOpenedMedia] = useState<string | null>(null);
  const closeMedia = useCallback(() => setOpenedMedia(null), []);
  const viewerItems = useMemo(
    () => (openedMedia ? chatMediaItems(allMessages, String(localUserIdStr ?? ''), getAppLanguage() === 'bn' ? 'আপনি' : 'You') : []),
    [openedMedia, allMessages, localUserIdStr],
  );
  const withMessage = (run: (m: IMessage) => void) => (id: string) => {
    const m = allMessagesRef.current.find(x => String(x._id) === id);
    if (m) run(m as IMessage);
  };

  const rowActions = useMemo<InboxRowActions>(
    () => ({
      openMedia: setOpenedMedia,
      handleReact: (...a) => latestValueRef.current.handleReact(...a),
      handleReply: (...a) => latestValueRef.current.handleReply(...a),
      handleDelete: (...a) => latestValueRef.current.handleDelete(...a),
      handleForward: (...a) => latestValueRef.current.handleForward(...a),
      handleReport: (...a) => latestValueRef.current.handleReport(...a),
      canEditMessage: (...a) => latestValueRef.current.canEditMessage(...a),
      handleEdit: (...a) => latestValueRef.current.handleEdit(...a),
      handlePressReplyPreview: (...a) => latestValueRef.current.handlePressReplyPreview(...a),
      retryMessage: (...a) => latestValueRef.current.retryMessage(...a),
      discardMessage: (...a) => latestValueRef.current.discardMessage(...a),
      reactionEmojiRow,
      conversationId: _conversationId,
      seenMessageId,
      groupSeen,
      groupSeenThrough: (messageId: string) => seenThrough(groupSeen, allMessagesRef.current, messageId),
      groupMembers,
      isGroup,
      isOldChat: !useV2Messages,
      peerAvatarUrl,
      peerName,
    }),
    [reactionEmojiRow, _conversationId, seenMessageId, groupSeen, groupMembers, isGroup, useV2Messages, peerAvatarUrl, peerName],
  );

  return (
    <InboxContext.Provider value={value}>
      <InboxRowActionsContext.Provider value={rowActions}>
        {children}
      </InboxRowActionsContext.Provider>
      <MediaViewer
        items={viewerItems}
        startId={openedMedia}
        onClose={closeMedia}
        onReply={withMessage(m => latestValueRef.current.handleReply(m))}
        onForward={withMessage(m => latestValueRef.current.handleForward(m))}
        onDelete={withMessage(m => latestValueRef.current.handleDelete(m))}
      />
      <MediaPreviewSheet items={pickedMedia} onCancel={cancelPickedMedia} onSend={sendPickedMedia} />
      <DocumentPreviewSheet document={pickedDocument} onCancel={cancelPickedDocument} onSend={sendPickedDocument} />
    </InboxContext.Provider>
  );
}

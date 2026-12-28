import type { PendingLogin } from '../services/loginApi';
import type { LoginId } from '../utils/loginIdentifier';
import { NavigatorScreenParams } from '@react-navigation/native';

import type { ConversationSummary } from '../context/ChatsContext';

type BottomTabNavigatorParamList = {
  /** `hope`: open the Hope AI sheet (an official update's button). */
  Home: { hope?: boolean } | undefined;
  Booking: undefined;
  Menu: undefined;
  Story: undefined;
  Notifications: undefined;
};

type AuthNavigatorParamList = {
  Login: undefined;
  /** `account`: known on this phone, only its password is needed. */
  EmailLogin: { prefill?: string; account?: { name: string; avatar: string | null } } | undefined;
  ForgotPassword: { prefill?: string } | undefined;
  DeviceApprovalWait: WaitingLogin;
  LoginCode: WaitingLogin;
};

/** A login that needs approval or a code: what was typed is needed again to finish it. */
type WaitingLogin = { pending: PendingLogin; id: LoginId; password: string };

type RootStackNavigatorParamList = AuthNavigatorParamList & {
  BottomTab: NavigatorScreenParams<BottomTabNavigatorParamList>;
  Inbox: {
    conversationId: string;
    /** Scroll the thread to this message (from Saved, Mentions, Pins, Search). */
    jumpToMessageId?: string;
    /** Chat the jump belongs to (informational). */
    chatId?: string;
    displayName?: string;
    avatarUrl?: string | null;
    token?: string;
    liveKitRoom?: string;
    /** When opened from Requests (chat not yet in ACTIVE inbox cache). */
    seedConversation?: ConversationSummary;
    /** Present when the chat was opened from a booking — enables booking controls. */
    bookingId?: number;
    /** Current messagingEnabled state for the linked booking. */
    messagingEnabled?: boolean;
    /** True when the booking was made with callType='group' — changes call notification dispatch. */
    isGroupBooking?: boolean;
    /**
     * A Hopenity post handed over from the share sheet. Rendered as a preview
     * above the composer with Send / dismiss — deliberately not auto-sent.
     */
    pendingShare?: {
      url: string;
      postId?: string | null;
      text?: string | null;
      image?: string | null;
    };
  };
  Profile: {
    /** conversation ID (same as ConversationSummary.id) */
    userId: string;
    /** Hopenity user ID — passed explicitly so openHopenityProfile works even when peerUserId is missing from the cached conversation. */
    peerUserId?: string;
  };
  Search: undefined;
  /** My QR code, or the scanner straight away. */
  QrCode: { scan?: boolean } | undefined;
  ConversationAction: {
    conversationId: string;
    conversationName: string;
    isGroup?: boolean;
    /** True when this conversation came from the v1 API (has conversationKey) — used to pick the block API version. */
    isV1Chat?: boolean;
    isMuted?: boolean;
    isPinned?: boolean;
    peerUserId?: string;
    /** For a chat that is not in the chat list yet. */
    avatarUrl?: string | null;
    isArchived?: boolean;
    /** When this chat was created from a booking, used for messaging toggle. */
    bookingId?: number;
    messagingEnabled?: boolean;
    /** True when the current user is the callee — only they can toggle messaging. */
    isBookingCallee?: boolean;
    /** Live booking lifecycle state — drives which booking actions are offered. */
    bookingStatus?: string;
    /** NONE | REQUESTED | APPROVED | REJECTED — shown to both parties. */
    bookingCancelStatus?: string;
  };
  EditSearchHistory: undefined;
  Archive: undefined;
  NotificationsSounds: { conversationId?: string } | undefined;
  PinnedMessages: { chatId?: string; kind?: 'DM' | 'GROUP'; canUnpin?: boolean; isV1Chat?: boolean; peerUserId?: string } | undefined;
  WordEffects: undefined;
  AutoSavePhotos: undefined;
  Nicknames: { conversationId: string } | undefined;
  MediaTab: NavigatorScreenParams<MediaTabNavigatorParamList>;
  AudioCall: {
    displayName?: string;
    liveKitRoom?: string;
    avatarUrl?: string | null;
    conversationId?: string;
    peerUserId?: string;
    callDirection?: 'outgoing' | 'incoming';
    /** True when calling a group conversation — all members are notified. */
    isGroupCall?: boolean;
  };
  NewGroup: undefined;
  GroupSetup: {
    /** User IDs selected in NewGroupScreen */
    selectedUserIds: string[];
    /** Display names matching selectedUserIds (for chips preview) */
    selectedNames: string[];
  };
  GroupInfo: {
    groupId: string;
    conversationId: string;
    /** Optimistic members passed back from AddGroupMembersScreen. Consumed once on focus. */
    newMembers?: { userId: string; name?: string; image?: string | null }[];
  };
  AddGroupMembers: {
    groupId: string;
    conversationId: string;
    /** Current member IDs — used to filter them out of the picker */
    existingMemberIds: string[];
  };
  JoinGroup: { inviteCode: string };
  PremiumCallSetup: undefined;
  MyBookings: undefined;
  /** Someone you can book, from a card on the Booking tab. */
  BookingPerson: {
    userId: string;
    name: string;
    image?: string | null;
    verified?: boolean;
    role?: string | null;
    username?: string | null;
  };
  BookCall: {
    targetUserId: string;
    targetName: string;
    targetAvatar?: string | null;
    isHopeWish?: boolean;
  };
  HopeWish: {
    targetUserId: string;
    targetName: string;
    targetAvatar?: string | null;
  };
  /** চিরকুট inbox: personal, or a page's (pageId); `id` opens that note. */
  Chirkut: { id?: string | number; pageId?: string | number } | undefined;
  /** One চিঠি on its own screen: pass the note (from the list) or its id (from a notification). */
  /** `anonymous`: whether the Chithi being answered was; the reply starts with the same choice. */
  ChithiReply: { id: number; anonymous?: boolean };
  ChirkutNote: { note?: import('../services/chirkutService').Chirkut; id?: string | number; link?: string | null; accept?: boolean; sealed?: boolean; /** One you sent (from the Sent list). */ sent?: boolean };
  TypingIndicator: undefined;
  BlockedUser: {
    /** Opened from a message request: close the request too. */
    isRequest?: boolean;
    chatId: string;
    peerName: string;
    isBlocked: boolean;
    /** True for groups and v2-native DMs — block/unblock must hit the v2 endpoint. */
    useV2?: boolean;
  };
  ReadReceipts: undefined;
  GroupAdds: undefined;
  Theme: { conversationId?: string } | undefined;
  RestrictUser: { conversationId: string; peerName: string; peerUserId?: string };
  ReportProblem: undefined;
  MessagePermissions: undefined;
  DisappearingMessages:
    | {
        conversationId?: string;
        /** Chat context so the timer message is sealed and sent like any message. */
        isGroup?: boolean;
        peerUserId?: string;
        isV1Chat?: boolean;
      }
    | undefined;
  Settings: undefined;
  MessageRequests: undefined;
  /** Encryption passphrase: first-time setup, or unlock on a new device. */
  EncryptionSetup: undefined;
  /** Out-of-band verification that nobody is intercepting a conversation. */
  SafetyNumber: { peerUserId?: string; peerName?: string } | undefined;
  Reactions: { conversationId?: string; chatId?: string; messageId?: string; myUserId?: string; v2?: boolean } | undefined;
  VideoCall: {
    displayName?: string;
    liveKitRoom?: string;
    avatarUrl?: string | null;
    conversationId?: string;
    peerUserId?: string;
    callDirection?: 'outgoing' | 'incoming';
    /** True when calling a group conversation — all members are notified. */
    isGroupCall?: boolean;
    /** Seller on a shop call: products to show on screen (shscalllive). */
    shopCall?: { customerName: string; products: { id: string; title: string; priceBdt: number }[] };
  };
  IncomingCall: {
    callKind: 'audio' | 'video';
    liveKitRoom: string;
    displayName: string;
    callerId?: string;
    avatarUrl?: string | null;
    /** When push includes it — used for missed-call rows in chat. */
    conversationId?: string;
    /** Skip ringing UI and accept immediately (used when Accept button pressed in notification). */
    autoAccept?: boolean;
    /** Group call — ring screen shows the group name with "{caller} started a call in {group}". */
    isGroupCall?: boolean;
    groupName?: string;
    groupPhotoUrl?: string | null;
    /** Server timestamp of the invite — tells a duplicate of an answered call from a new one. */
    sentAtMs?: number;
  };
  /** Full-screen Story viewer (ring index into `setStoryFeedRings` cache). */
  /** `origin`: where the tapped story is on screen; the viewer grows out of it and closes back into it. */
  StoryViewer: { ringIndex: number; origin?: { x: number; y: number; width: number; height: number } };
  /** In-app story creation screen. */
  CreateStory: { initialImageUri?: string } | undefined;
  /** List of blocked people and pages with unblock action. */
  BlockedPeople: undefined;
  Devices: undefined;
  Storage: undefined;
  CallHistory: undefined;
  SellerCartView: { shopId: string; customerName: string };
  SellerOrders: undefined;
  SellerInbox: undefined;
  /** Sample shop chat (debug builds). */
  ShopChatSample: { as: 'customer' | 'seller'; name?: string };
  ShopAwayHours: undefined;
  ShopOrderTracking: { orderId: string; openProblem?: boolean };
  ShopCheckout: { shopId: string };
  ShopCart: { shopId?: string } | undefined;
  StickerStore: undefined;
  ShopCampaigns: undefined;
  ClickToChatAd: { ad: import("../services/v2/ads").Ad };
  AdPreferences: undefined;
  BusinessOffers: undefined;
  HiddenChatsSettings: undefined;
  HiddenChats: undefined;
  HiddenChatsIntro: { chatId?: string; chatName?: string; mode?: 'hide' | 'code' | 'practice' | 'open' };
  ChatLockedChats: undefined;
  ChatLockNotifications: { chatName?: string } | undefined;
  ChatLockSettings: { chatId: string; chatName: string };
  ChatLockReset: { kind: 'chat'; chatId: string; chatName: string } | { kind: 'hidden' };
  ChatUnlock: { chatId: string; chatName: string; avatarUrl?: string; purpose?: 'open' | 'remove' | 'change'; next?: { route: string; params?: any } };
  ChatLockSetup: { chatId: string; chatName: string; mode?: 'new' | 'change' };
  ChatLockIntro: { chatId: string; chatName: string };
  DataSaver: undefined;
  QuickReplies: undefined;
  ChatSearch: { chatId: string; chatName?: string };
  Mentions: { chatId?: string } | undefined;
  SavedMessages: undefined;
  ScheduledMessages: undefined;
  GroupLeave: { groupId: string; conversationId?: string };
  GroupLog: { groupId: string; conversationId?: string };
  GroupRequests: { groupId: string; conversationId?: string };
  GroupInvite: { groupId: string; conversationId?: string };
  GroupPermissions: { groupId: string; conversationId?: string };
  GroupAdminRights: { groupId: string; conversationId?: string; userId?: string; name?: string };
  GroupMembers: { groupId: string; conversationId?: string };
  GroupManage: { groupId: string; conversationId?: string };
  // HopeChat 2.0
  OfficialChat: undefined;
  OfficialInfo: undefined;
  NewChat: undefined;
  BookingConfirmed: { bookingId?: string | number; pending?: boolean } | undefined;
  BookingWaitingRoom: { bookingId?: string | number } | undefined;
  BookingReschedule: { bookingId?: string | number } | undefined;
  BookingCancel: { bookingId?: string | number } | undefined;
  BookingNoShow: { bookingId?: string | number } | undefined;
  BookingRate: { bookingId?: string | number } | undefined;
  CreatorDashboard: undefined;
  BookingRules: undefined;
  BookingRequest: { bookingId?: string | number } | undefined;
};

type MediaTabNavigatorParamList = {
  Media: undefined;
  Files: undefined;
  Links: undefined;
};

type PublicStackNavigatorParamList = AuthNavigatorParamList;

export type {
  BottomTabNavigatorParamList,
  RootStackNavigatorParamList,
  MediaTabNavigatorParamList,
  PublicStackNavigatorParamList,
};

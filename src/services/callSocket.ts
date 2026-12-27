/**
 * WebSocket (Socket.IO) channel for real-time call signaling.
 *
 * Primary path: Socket.IO (< 100 ms -- used when callee has the app foregrounded).
 * Fallback path: FCM push (used when callee's app is backgrounded / device offline).
 *
 * socket.io-client is loaded lazily inside connect() -- never at module evaluation
 * time -- so its browser-environment detection code runs only after the React
 * Native bridge is fully set up.
 */
import type { RequestChange } from './messageRequests';
import { API_BASE_URL } from '../config/env';
import { handleGroupRekeyEvent } from './e2ee/groupRekey';
import { onGroupMembershipChanged, syncSenderKeys } from './e2ee/groupSenderKeys';
import { clearGroupInvites, refreshGroupInvites } from './v2/groupInvites';

const SOCKET_URL = API_BASE_URL.replace(/\/+$/, '');

type CallSocketListener = (data: Record<string, string>) => void;

type MessageDeletedListener = (data: { messageId: number; chatId: number }) => void;
type MessageEditedListener = (data: { chatId: string; message: Record<string, unknown> }) => void;
/** `v1` tells a v1 chat apart from the v2 thread with the same id. */
type MessagePinnedListener = (data: { chatId: string; messageId: string; pinned: boolean; v1: boolean }) => void;
type MessageReactionListener = (data: {
  chatId: string;
  messageId: string;
  reactions: Array<{ emoji: string; userId: string }>;
  /**
   * Legacy (v1) servers send one person's change instead of the full list, and
   * no chatId. When set, `reactions` is empty and this delta must be applied to
   * the message the client already has.
   */
  delta?: { userId: string; emoji: string; removed: boolean };
}) => void;
/**
 * The server emits the whole message row on `new_message`, not just an id.
 * Carrying it through lets the inbox render the message straight away instead
 * of firing a second REST round-trip to fetch what it was already handed.
 */
type NewMessageListener = (data: {
  chatId: number;
  message?: Record<string, unknown>;
}) => void;
type TypingListener = (data: { chatId: number; userId: string }) => void;
/** A group has one live call; this keeps every member's "Join call" banner in sync. */
type GroupCallStateListener = (data: {
  threadId: string;
  active: boolean;
  liveKitRoom: string;
  callKind: string;
  startedByUserId: string;
  startedByName: string;
  participantCount: number;
}) => void;
/** Word effects animate on BOTH devices, so the emoji travels with the event. */
type WordEffectListener = (data: {
  chatId: string;
  emoji: string;
  word: string;
  fromUserId: string;
}) => void;
/** The chat theme is shared by every participant, so a change has to reach the other end live. */
type ChatThemeUpdatedListener = (data: {
  chatId: string;
  theme: string | null;
}) => void;
/** Nicknames are shared by every participant of a chat, so a change has to reach the other end live. */
type NicknamesUpdatedListener = (data: {
  chatId: string;
  nicknames: Record<string, string>;
}) => void;
/** Server pushes this to everyone currently `watch_presence`-ing this userId. */
type PresenceListener = (data: {
  userId: string;
  isOnline: boolean;
  lastSeenAt?: string | null;
}) => void;

/** `readerUserId` and `lastReadMessageId` come only for groups, only when both sides share read receipts. */
export type MessagesReadEvent = {
  chatId: string;
  readByUserId: string;
  readAt: string;
  readerUserId?: string;
  lastReadMessageId?: string;
};

class CallSocketService {
  private socket: any = null;
  private token: string | null = null;
  private userId: string | null = null;
  private incomingCallListeners: Set<CallSocketListener> = new Set();
  private cancelledListeners: Set<CallSocketListener> = new Set();
  private ringingListeners: Set<CallSocketListener> = new Set();
  private messageDeletedListeners: Set<MessageDeletedListener> = new Set();
  private messagesReadListeners = new Set<(e: MessagesReadEvent) => void>();
  private messageDeliveredListeners = new Set<(e: { chatId: string; messageId: string; deliveredToUserId: string }) => void>();
  private messageEditedListeners: Set<MessageEditedListener> = new Set();
  private messagePinnedListeners: Set<MessagePinnedListener> = new Set();
  private messageReactionListeners: Set<MessageReactionListener> = new Set();
  private newMessageListeners: Set<NewMessageListener> = new Set();
  private requestChangedListeners: Set<(e: RequestChange) => void> = new Set();
  /** "chatId:messageId" → first-seen time, for deduping the double new_message fan-out. */
  private recentMessageIds: Map<string, number> = new Map();
  /** Room → when its callee last acked ringing (see wasRingingRecently). */
  private ringingAt: Map<string, number> = new Map();
  private userTypingListeners: Set<TypingListener> = new Set();
  private userStoppedTypingListeners: Set<TypingListener> = new Set();
  private nicknamesUpdatedListeners: Set<NicknamesUpdatedListener> = new Set();
  private chatThemeUpdatedListeners: Set<ChatThemeUpdatedListener> = new Set();
  private chatLockListeners: Set<() => void> = new Set();
  private locationListeners: Set<(event: 'location:started' | 'location:update' | 'location:stopped', data: Record<string, unknown>) => void> = new Set();
  private pollUpdatedListeners: Set<(e: { chatId: string; pollId: string }) => void> = new Set();
  private wordEffectListeners: Set<WordEffectListener> = new Set();
  private groupCallStateListeners: Set<GroupCallStateListener> = new Set();
  private presenceListeners: Set<PresenceListener> = new Set();
  private officialListeners: Set<() => void> = new Set();
  /** Re-asserted on reconnect — a silent server restart drops room membership. */
  private watchedPresenceIds: Set<string> = new Set();
  /**
   * Chat rooms this device has asked to join (usually just the one thread
   * currently open). Tracked separately from the emit itself because a
   * reconnect drops room membership server-side even though the client still
   * holds "the same" socket — without re-asserting these on 'connect', a
   * network blip while a chat was open silently and permanently lost message
   * notifications for that chat (the backend treats room membership as "user
   * is watching live" and suppresses the push).
   */
  private joinedChatIds: Set<string> = new Set();
  /** Newest message per chat still to be confirmed as received. */
  private receivedIds = new Map<number, number>();

  connect(authToken: string, userId?: string): void {
    if (this.socket && this.token === authToken) {
      // Same credentials: reuse the existing socket. If it is merely offline
      // (network blip, or the app was backgrounded past the reconnect budget)
      // kick it instead of tearing down — rebuilding drops the reconnect state
      // machine and was leaving the app deaf to incoming calls until restart.
      if (this.userId == null && userId) this.userId = userId;
      if (!this.socket.connected) {
        try { this.socket.connect(); } catch { /* */ }
      }
      return;
    }
    this.disconnect();
    this.token = authToken;
    this.userId = userId ?? null;

    // Lazy-load socket.io-client ONLY when connect() is called (inside a useEffect).
    // Loading it at module-evaluation time causes Android crashes because
    // socket.io-client runs browser-environment detection before RN polyfills are ready.
    let io: any;
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      io = require('socket.io-client').io;
    } catch {
      if (__DEV__) {
        console.warn('[CallSocket] socket.io-client not available -- FCM fallback active.');
      }
      return;
    }

    try {
      this.socket = io(SOCKET_URL, {
        auth: { token: authToken },
        transports: ['websocket'],
        reconnection: true,
        reconnectionDelay: 1000,
        // Never stop trying. A finite budget (was 5 attempts / ~5s) meant any
        // outage longer than a few seconds — exactly what happens when a call
        // drops — permanently killed call signaling for the whole session.
        reconnectionAttempts: Infinity,
        reconnectionDelayMax: 10_000,
        randomizationFactor: 0.5,
        timeout: 10_000,
      });

      this.socket.on('connect', () => {
        if (__DEV__) console.log('[CallSocket] connected', this.socket?.id);
        // Join the user-specific room so the server can deliver personal events
        // (incoming_call, call_cancelled, call_ringing) via io.to(`user_${userId}`).
        if (this.userId) {
          try { this.socket?.emit('join_user', this.userId); } catch { /* */ }
        }
        // Re-assert presence subscriptions: a reconnect drops room membership
        // server-side even though the client still holds the same socket.
        this.watchedPresenceIds.forEach(id => {
          try { this.socket?.emit('watch_presence', id); } catch { /* */ }
        });
        // Same reasoning for chat rooms — see joinedChatIds' doc comment above.
        this.joinedChatIds.forEach(id => {
          try { this.socket?.emit('join_chat', id); } catch { /* */ }
        });
        void refreshGroupInvites();
        // Back online: what was sent meanwhile is on this phone now, so its senders see Delivered.
        try { this.socket?.emit('messages_caught_up'); } catch { /* */ }
      });
      this.socket.on('disconnect', (reason: string) => {
        if (__DEV__) console.log('[CallSocket] disconnected', reason);
        // socket.io does not auto-reconnect when the server closed the socket
        // deliberately; without this the client stays offline forever.
        if (reason === 'io server disconnect') {
          setTimeout(() => {
            try { this.socket?.connect(); } catch { /* */ }
          }, 1000);
        }
      });
      this.socket.on('connect_error', (e: unknown) => {
        if (__DEV__) console.log('[CallSocket] connect_error', e);
      });
      this.socket.on('incoming_call', (data: unknown) => {
        const normalized = normalizeSocketData(data);
        if (!normalized) return;
        this.incomingCallListeners.forEach(l => { try { l(normalized); } catch { /* */ } });
      });
      this.socket.on('call_cancelled', (data: unknown) => {
        const normalized = normalizeSocketData(data);
        if (!normalized) return;
        this.cancelledListeners.forEach(l => { try { l(normalized); } catch { /* */ } });
      });
      this.socket.on('call_ringing', (data: unknown) => {
        const normalized = normalizeSocketData(data);
        if (!normalized) return;
        if (normalized.liveKitRoom) this.ringingAt.set(normalized.liveKitRoom, Date.now());
        this.ringingListeners.forEach(l => { try { l(normalized); } catch { /* */ } });
      });
      this.socket.on('message_deleted', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        // v2 sends `messageId`; older emitters only a row with `id`.
        const payload = { messageId: Number(d.messageId ?? d.id), chatId: Number(d.chatId) };
        this.messageDeletedListeners.forEach(l => { try { l(payload); } catch { /* */ } });
      });
      this.socket.on('message_edited', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const chatId = String(d.chatId ?? d.chat_id ?? '');
        if (!chatId) return;
        this.messageEditedListeners.forEach(l => { try { l({ chatId, message: d }); } catch { /* */ } });
      });
      this.socket.on('message:pinned', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const chatId = String(d.chatId ?? '');
        if (!chatId) return;
        const payload = { chatId, messageId: String(d.messageId ?? ''), pinned: d.pinned === true, v1: d.chatScope === 'v1' };
        this.messagePinnedListeners.forEach(l => { try { l(payload); } catch { /* */ } });
      });
      this.socket.on('message_reaction', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const chatId = String(d.chatId ?? '');
        const messageId = String(d.messageId ?? '');
        if (messageId && !Array.isArray(d.reactions) && d.userId) {
          const delta = {
            userId: String(d.userId),
            emoji: String(d.emoji ?? ''),
            removed: !!d.removed,
          };
          this.messageReactionListeners.forEach(l => { try { l({ chatId, messageId, reactions: [], delta }); } catch { /* */ } });
          return;
        }
        if (!chatId || !messageId || !Array.isArray(d.reactions)) return;
        const reactions = (d.reactions as Array<Record<string, unknown>>).map(r => ({
          emoji: String(r.emoji ?? ''),
          userId: String(r.userId ?? ''),
        }));
        this.messageReactionListeners.forEach(l => { try { l({ chatId, messageId, reactions }); } catch { /* */ } });
      });
      // A message request was accepted or removed (possibly on another device).
      for (const [event, type] of [['chat_request_accepted', 'accepted'], ['chat_request_removed', 'removed']] as const) {
        this.socket.on(event, (data: unknown) => {
          const d = (data ?? {}) as Record<string, unknown>;
          const chatId = String(d.chatId ?? d.id ?? '');
          if (!chatId) return;
          const change: RequestChange = { chatId, type, v1: d.chatScope ? d.chatScope === 'v1' : undefined };
          this.requestChangedListeners.forEach(l => { try { l(change); } catch { /* */ } });
        });
      }
      this.socket.on('new_message', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        // chatId lives on the message row itself; older emitters sent only it.
        const chatId = Number(d.chatId ?? d.chat_id);
        if (!Number.isFinite(chatId)) return;
        // The server emits every message to the chat room AND to each
        // participant's user room, so a client in both gets it twice — which
        // bumped the chat list's unread count by 2 and did all the work twice.
        // Only rows with an id are deduped; bare `{ chatId }` pings still pass.
        const msgId = d.id != null ? `${chatId}:${String(d.id)}` : '';
        if (msgId) {
          const now = Date.now();
          const seenAt = this.recentMessageIds.get(msgId);
          if (seenAt != null && now - seenAt < 60_000) return;
          this.recentMessageIds.set(msgId, now);
          if (this.recentMessageIds.size > 300) {
            for (const [k, t] of this.recentMessageIds) {
              if (now - t > 60_000 || this.recentMessageIds.size > 200) this.recentMessageIds.delete(k);
              else break;
            }
          }
        }
        if (d.id != null) this.confirmReceived(chatId, d);
        const payload = { chatId, message: d };
        this.newMessageListeners.forEach(l => { try { l(payload); } catch { /* */ } });
      });
      this.socket.on('nicknames_updated', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const chatId = String(d.chatId ?? d.chat_id ?? '');
        const nicknames = (d.nicknames ?? {}) as Record<string, string>;
        if (!chatId || typeof nicknames !== 'object') return;
        this.nicknamesUpdatedListeners.forEach(l => {
          try { l({ chatId, nicknames }); } catch { /* */ }
        });
      });
      this.socket.on('group_call_state', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const threadId = String(d.threadId ?? d.chatId ?? '');
        if (!threadId) return;
        const payload = {
          threadId,
          active: d.active === true || d.active === 'true',
          liveKitRoom: String(d.liveKitRoom ?? ''),
          callKind: String(d.callKind ?? ''),
          startedByUserId: String(d.startedByUserId ?? ''),
          startedByName: String(d.startedByName ?? ''),
          participantCount: Number(d.participantCount ?? 0),
        };
        this.groupCallStateListeners.forEach(l => { try { l(payload); } catch { /* */ } });
      });
      this.socket.on('group_invite', () => { void refreshGroupInvites(); });
      this.socket.on('group:rekey', (data: unknown) => {
        const d = (data ?? {}) as { groupId?: unknown; epoch?: unknown };
        const epoch = typeof d.epoch === 'number' ? d.epoch : Number(d.epoch);
        try { handleGroupRekeyEvent(String(d.groupId ?? ''), Number.isFinite(epoch) ? epoch : null); } catch { /* */ }
        try { onGroupMembershipChanged(String(d.groupId ?? '')); } catch { /* */ }
      });
      // A group member handed this device their sender key (HCG2): fetch it now.
      this.socket.on('e2ee:senderkey', () => {
        if (this.token) void syncSenderKeys(this.token);
      });
      this.socket.on('word_effect', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const emoji = String(d.emoji ?? '');
        const chatId = String(d.chatId ?? d.chat_id ?? '');
        if (!emoji || !chatId) return;
        const payload = {
          chatId,
          emoji,
          word: String(d.word ?? ''),
          fromUserId: String(d.fromUserId ?? ''),
        };
        this.wordEffectListeners.forEach(l => { try { l(payload); } catch { /* */ } });
      });
      for (const ev of ['location:started', 'location:update', 'location:stopped'] as const) {
        this.socket.on(ev, (data: unknown) => {
          if (!data || typeof data !== 'object') return;
          this.locationListeners.forEach(l => { try { l(ev, data as Record<string, unknown>); } catch { /* */ } });
        });
      }
      // Counts only; the bubble refetches. No voter ids travel here.
      for (const ev of ['poll:updated', 'poll:closed']) {
        this.socket.on(ev, (data: unknown) => {
          if (!data || typeof data !== 'object') return;
          const d = data as Record<string, unknown>;
          const e = { chatId: String(d.chatId ?? ''), pollId: String(d.pollId ?? '') };
          if (!e.chatId || !e.pollId) return;
          this.pollUpdatedListeners.forEach(l => { try { l(e); } catch { /* */ } });
        });
      }
      // Carries no passcode: only "your locks changed", then the app refetches.
      this.socket.on('chat_lock:updated', () => {
        this.chatLockListeners.forEach(l => { try { l(); } catch { /* */ } });
      });
      this.socket.on('chat_theme_updated', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const chatId = String(d.chatId ?? d.chat_id ?? '');
        if (!chatId) return;
        const theme = d.theme == null ? null : String(d.theme);
        this.chatThemeUpdatedListeners.forEach(l => {
          try { l({ chatId, theme }); } catch { /* */ }
        });
      });
      // Official HopeChat account: an update was sent or unsent.
      const official = () => this.officialListeners.forEach(l => { try { l(); } catch { /* */ } });
      this.socket.on('official:update', official);
      this.socket.on('official:unsend', official);
      this.socket.on('messages_read', (data: unknown) => {
        const d = (data ?? {}) as Record<string, unknown>;
        const e: MessagesReadEvent = { chatId: String(d.chatId ?? ''), readByUserId: String(d.readByUserId ?? ''), readAt: String(d.readAt ?? '') };
        if (d.readerUserId && d.lastReadMessageId) {
          e.readerUserId = String(d.readerUserId);
          e.lastReadMessageId = String(d.lastReadMessageId);
        }
        if (!e.chatId || !e.readByUserId) return;
        this.messagesReadListeners.forEach(l => { try { l(e); } catch { /* */ } });
      });
      this.socket.on('message_delivered', (data: unknown) => {
        const d = (data ?? {}) as Record<string, unknown>;
        const e = { chatId: String(d.chatId ?? ''), messageId: String(d.messageId ?? ''), deliveredToUserId: String(d.deliveredToUserId ?? '') };
        if (!e.chatId || !e.messageId) return;
        this.messageDeliveredListeners.forEach(l => { try { l(e); } catch { /* */ } });
      });
      this.socket.on('presence_changed', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const presenceUserId = String(d.userId ?? d.user_id ?? '');
        if (!presenceUserId) return;
        const payload = {
          userId: presenceUserId,
          isOnline: d.isOnline === true || d.isOnline === 'true',
          lastSeenAt:
            d.lastSeenAt != null ? String(d.lastSeenAt) : (d.last_active_at != null ? String(d.last_active_at) : null),
        };
        this.presenceListeners.forEach(l => { try { l(payload); } catch { /* */ } });
      });
      this.socket.on('user_typing', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const payload = { chatId: Number(d.chatId), userId: String(d.userId ?? '') };
        this.userTypingListeners.forEach(l => { try { l(payload); } catch { /* */ } });
      });
      this.socket.on('user_stopped_typing', (data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const d = data as Record<string, unknown>;
        const payload = { chatId: Number(d.chatId), userId: String(d.userId ?? '') };
        this.userStoppedTypingListeners.forEach(l => { try { l(payload); } catch { /* */ } });
      });
    } catch (e) {
      if (__DEV__) console.warn('[CallSocket] connect error', e);
      this.socket = null;
    }
  }

  /**
   * Cheap liveness kick — safe to call on every network regain / app foreground.
   * Reconnects the existing socket, or builds one if we were never connected.
   */
  ensureConnected(authToken?: string | null, userId?: string | null): void {
    const token = authToken ?? this.token;
    if (!token) return;
    if (!this.socket) {
      this.connect(token, userId ?? undefined);
      return;
    }
    if (this.socket.connected) {
      // Re-assert room membership: a silent server restart drops rooms while
      // the client still believes it is connected.
      if (this.userId) {
        try { this.socket.emit('join_user', this.userId); } catch { /* */ }
      }
      return;
    }
    try { this.socket.connect(); } catch { /* */ }
  }

  /** Tells the server this phone has the message. Many at once in one chat: only the last one is sent, it covers the rest. */
  private confirmReceived(chatId: number, message: Record<string, unknown>): void {
    const sender = String(message.senderId ?? message.sender_id ?? message.senderUserId ?? '');
    const messageId = Number(message.id);
    if (!Number.isInteger(messageId) || (sender && sender === this.userId)) return;
    const waiting = this.receivedIds.has(chatId);
    this.receivedIds.set(chatId, Math.max(messageId, this.receivedIds.get(chatId) ?? 0));
    if (waiting) return;
    setTimeout(() => {
      const newest = this.receivedIds.get(chatId);
      this.receivedIds.delete(chatId);
      // Not connected any more: `messages_caught_up` says it on the next connection.
      if (newest == null || !this.socket?.connected) return;
      try { this.socket.emit('message_received', { chatId, messageId: newest }); } catch { /* */ }
    }, 250);
  }

  disconnect(): void {
    this.receivedIds.clear();
    clearGroupInvites();
    if (this.socket) {
      try { this.socket.removeAllListeners(); } catch { /* */ }
      try { this.socket.disconnect(); } catch { /* */ }
      this.socket = null;
    }
    this.token = null;
    this.userId = null;
    this.watchedPresenceIds.clear();
  }

  onIncomingCall(listener: CallSocketListener): () => void {
    this.incomingCallListeners.add(listener);
    return () => this.incomingCallListeners.delete(listener);
  }

  onCallCancelled(listener: CallSocketListener): () => void {
    this.cancelledListeners.add(listener);
    return () => this.cancelledListeners.delete(listener);
  }

  /** Caller subscribes: fires when callee's device receives the ring. */
  /**
   * True when the callee acknowledged ringing for this room within `withinMs`.
   * The server can send that ack while the caller's invite request is still in
   * flight — before the call screen exists to listen — so screens read this on
   * mount instead of only waiting for the next event.
   */
  wasRingingRecently(liveKitRoom: string, withinMs = 20_000): boolean {
    const at = liveKitRoom ? this.ringingAt.get(liveKitRoom) : undefined;
    return at != null && Date.now() - at <= withinMs;
  }

  onCallRinging(listener: CallSocketListener): () => void {
    this.ringingListeners.add(listener);
    return () => this.ringingListeners.delete(listener);
  }

  /**
   * Callee emits this immediately on receiving incoming_call so the caller's UI
   * can switch from "Calling…" to "Ringing…" only when the device is actually ringing.
   */
  emitCallRinging(liveKitRoom: string, callerId: string): void {
    if (!this.socket?.connected || !liveKitRoom || !callerId) return;
    try {
      this.socket.emit('call_ringing', { liveKitRoom, callerId });
    } catch { /* */ }
  }

  joinChatRoom(chatId: string | number): void {
    const id = String(chatId);
    // Tracked even if the socket is mid-reconnect right now — the 'connect'
    // handler below re-asserts every tracked id, so this still joins as soon
    // as the connection comes back instead of being silently dropped forever.
    this.joinedChatIds.add(id);
    if (!this.socket?.connected) return;
    try { this.socket.emit('join_chat', id); } catch { /* */ }
  }

  leaveChatRoom(chatId: string | number): void {
    const id = String(chatId);
    this.joinedChatIds.delete(id);
    if (!this.socket?.connected) return;
    try { this.socket.emit('leave_chat', id); } catch { /* */ }
  }

  /** Subscribe to live online/offline updates for one friend. */
  watchPresence(userId: string): void {
    if (!userId) return;
    this.watchedPresenceIds.add(userId);
    if (!this.socket?.connected) return;
    try { this.socket.emit('watch_presence', userId); } catch { /* */ }
  }

  unwatchPresence(userId: string): void {
    if (!userId) return;
    this.watchedPresenceIds.delete(userId);
    if (!this.socket?.connected) return;
    try { this.socket.emit('unwatch_presence', userId); } catch { /* */ }
  }

  onPresenceChanged(listener: PresenceListener): () => void {
    this.presenceListeners.add(listener);
    return () => this.presenceListeners.delete(listener);
  }

  onOfficialUpdate(listener: () => void): () => void {
    this.officialListeners.add(listener);
    return () => this.officialListeners.delete(listener);
  }

  onMessagesRead(listener: (e: MessagesReadEvent) => void): () => void {
    this.messagesReadListeners.add(listener);
    return () => this.messagesReadListeners.delete(listener);
  }

  onMessageDelivered(listener: (e: { chatId: string; messageId: string; deliveredToUserId: string }) => void): () => void {
    this.messageDeliveredListeners.add(listener);
    return () => this.messageDeliveredListeners.delete(listener);
  }

  onMessageDeleted(listener: MessageDeletedListener): () => void {
    this.messageDeletedListeners.add(listener);
    return () => this.messageDeletedListeners.delete(listener);
  }

  onMessageEdited(listener: MessageEditedListener): () => void {
    this.messageEditedListeners.add(listener);
    return () => this.messageEditedListeners.delete(listener);
  }

  onMessagePinned(listener: MessagePinnedListener): () => void {
    this.messagePinnedListeners.add(listener);
    return () => this.messagePinnedListeners.delete(listener);
  }

  onMessageReaction(listener: MessageReactionListener): () => void {
    this.messageReactionListeners.add(listener);
    return () => this.messageReactionListeners.delete(listener);
  }

  onRequestChanged(listener: (e: RequestChange) => void): () => void {
    this.requestChangedListeners.add(listener);
    return () => this.requestChangedListeners.delete(listener);
  }

  onNewMessage(listener: NewMessageListener): () => void {
    this.newMessageListeners.add(listener);
    return () => this.newMessageListeners.delete(listener);
  }

  /**
   * Send a chat message over the open socket and wait for the server's ack.
   * Resolves `undefined` when the socket is down or the ack never comes, so the
   * caller can fall back to HTTP instead of losing the message.
   */
  sendChatMessage(
    chatId: string | number,
    body: Record<string, unknown>,
    timeoutMs = 8000,
  ): Promise<Record<string, unknown> | undefined> {
    const socket = this.socket;
    if (!socket?.connected) return Promise.resolve(undefined);
    return new Promise(resolve => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        resolve(undefined);
      }, timeoutMs);
      try {
        socket.emit('send_message', { chatId: String(chatId), ...body }, (res: unknown) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(res && typeof res === 'object' ? (res as Record<string, unknown>) : undefined);
        });
      } catch {
        done = true;
        clearTimeout(timer);
        resolve(undefined);
      }
    });
  }

  emitTyping(chatId: string | number, userId: string): void {
    if (!this.socket?.connected) return;
    try { this.socket.emit('typing', { chatId: Number(chatId), userId }); } catch { /* */ }
  }

  emitStopTyping(chatId: string | number, userId: string): void {
    if (!this.socket?.connected) return;
    try { this.socket.emit('stop_typing', { chatId: Number(chatId), userId }); } catch { /* */ }
  }

  onUserTyping(listener: TypingListener): () => void {
    this.userTypingListeners.add(listener);
    return () => this.userTypingListeners.delete(listener);
  }

  onNicknamesUpdated(listener: NicknamesUpdatedListener): () => void {
    this.nicknamesUpdatedListeners.add(listener);
    return () => this.nicknamesUpdatedListeners.delete(listener);
  }

  /** Tell the other end to play a word effect we just matched locally. */
  emitWordEffect(chatId: string | number, emoji: string, word: string): void {
    if (!this.socket?.connected || !emoji) return;
    try {
      this.socket.emit('word_effect', { chatId: Number(chatId), emoji, word });
    } catch { /* */ }
  }

  onGroupCallState(listener: GroupCallStateListener): () => void {
    this.groupCallStateListeners.add(listener);
    return () => this.groupCallStateListeners.delete(listener);
  }

  onWordEffect(listener: WordEffectListener): () => void {
    this.wordEffectListeners.add(listener);
    return () => this.wordEffectListeners.delete(listener);
  }

  onLocationEvent(listener: (event: 'location:started' | 'location:update' | 'location:stopped', data: Record<string, unknown>) => void): () => void {
    this.locationListeners.add(listener);
    return () => { this.locationListeners.delete(listener); };
  }

  onPollUpdated(listener: (e: { chatId: string; pollId: string }) => void): () => void {
    this.pollUpdatedListeners.add(listener);
    return () => { this.pollUpdatedListeners.delete(listener); };
  }

  onChatLockUpdated(listener: () => void): () => void {
    this.chatLockListeners.add(listener);
    return () => this.chatLockListeners.delete(listener);
  }

  onChatThemeUpdated(listener: ChatThemeUpdatedListener): () => void {
    this.chatThemeUpdatedListeners.add(listener);
    return () => this.chatThemeUpdatedListeners.delete(listener);
  }

  onUserStoppedTyping(listener: TypingListener): () => void {
    this.userStoppedTypingListeners.add(listener);
    return () => this.userStoppedTypingListeners.delete(listener);
  }

  isConnected(): boolean {
    return this.socket?.connected === true;
  }
}

function normalizeSocketData(data: unknown): Record<string, string> | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(data as object)) {
    if (typeof v === 'string') out[k] = v;
    else if (v != null && (typeof v === 'number' || typeof v === 'boolean'))
      out[k] = String(v);
  }
  return Object.keys(out).length > 0 ? out : null;
}

export const callSocket = new CallSocketService();

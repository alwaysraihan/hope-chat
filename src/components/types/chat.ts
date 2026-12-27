import { IMessage } from 'react-native-gifted-chat';

export type MediaType = 'voice' | 'image' | 'video';

export interface MediaPayload {
  type: MediaType;
  url?: string;
  localUri?: string;
  remoteUri?: string;
  duration?: number;
  uploading?: boolean;
  error?: boolean;
  thumbnail?: string;
  width?: number;
  height?: number;
  /** Bytes, when known — shown on the Data saver download placeholder. */
  size?: number;
}

export interface ReactionItem {
  emoji: string;
  userId: string;
  userName: string;
  avatar?: string | null;
}

export type DonationRequestType = 'blood' | 'food' | 'essential' | 'product' | 'general';

export interface DonationRequestPayload {
  donationId: number;
  postId: string;
  status?: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  /** Discriminates blood / food / essential (product) requests for display. */
  requestType?: DonationRequestType;
}

/** Premium-call / Hope Wish booking confirmation card. */
export interface BookingCardPayload {
  bookingId: number;
  isHopeWish: boolean;
  peerName: string;
  /** Delivery deadline (wish) or call start (call), ISO or display string. */
  whenLabel: string;
  timeLabel?: string;
  durationMinutes?: number;
  amount?: number;
  /** Status baked into the message at send time; refreshed live where possible. */
  status: BookingCardStatus;
}

/** A reply sent from the story viewer — mirrors the `story` object Hopenity web's
 * Messages.tsx renders inline on the message row (`m.story`). */
export interface StoryReplyPayload {
  storyId: string;
  type: string;
  mediaUrl?: string | null;
  thumbnailUrl?: string | null;
  content?: string | null;
  /** ISO timestamp — past this the story can no longer be opened. */
  expiresAt?: string | null;
  authorName?: string;
  authorAvatarUrl?: string | null;
}

export type BookingCardStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'IN_CALL'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'
  /** Ended by a participant — read-only history. */
  | 'CLOSED';

// gifted-chat 3.6 added its own `reactions` shape; ours (ReactionItem[]) replaces it.
export interface ExtendedMessage extends Omit<IMessage, 'reactions'> {
  /** Synthetic full-width welcome card at top of thread (Hopenity UX). */
  threadIntro?: {
    verified?: boolean;
    peerName: string;
    subtitle?: string;
    avatarUrl?: string | null;
  };
  /** Server-originated category — drives timeline styling for calls / voice / donation. */
  /** A poll: decrypted text plus the server poll id (counts come from the server). */
  poll?: { pollId: string; question: string; options: string[] };
  messageKind?:
    | 'call_log'
    | 'voice_note'
    | 'text'
    | 'donation_request'
    | 'booking_card'
    | 'story_reply'
    | 'system';
  /** A disappearing-messages timer change (seconds; 0 = off). Renders as a system line. */
  timerSeconds?: number;
  donationRequest?: DonationRequestPayload;
  bookingCard?: BookingCardPayload;
  storyReply?: StoryReplyPayload;
  /** When the API returns receipts (outgoing messages). */
  delivery?: {
    state: 'sent' | 'delivered' | 'read';
    readAt?: string;
  };
  /** Group messages: members (not the sender) the server says have read this one. */
  readByUserIds?: string[];
  /** When API provides direction flags (`isOutgoing`, `direction`, …) for bubble alignment. */
  outgoingHint?: boolean;
  media?: MediaPayload;
  /**
   * A group message whose sender-key/legacy key we don't currently hold (or
   * whose cached member list is stale relative to the sender's, deriving a
   * different key). `.text` is the neutral "🔒 Decrypting…" placeholder shown
   * meanwhile; this keeps the real ciphertext around so the retro-decrypt
   * sweep can retry once our key catches up, without ever having rendered the
   * raw envelope in the meantime.
   */
  pendingCipherText?: string;
  /** HCG2 media URLs whose sender key had not arrived; retried when it does. */
  pendingMediaCipher?: { remoteUri?: string; url?: string };
  pending?: boolean;
  failed?: boolean;
  /** Set when the server refused this message for a reason a retry cannot fix (announcement mode, muted). Shown in place of "Tap to retry". */
  retryBlockedReason?: string;
  /** HopeChat 2.0 typed kind (file, location, contact, sticker, gif, ...) and its plaintext meta. */
  kind?: string;
  kindMeta?: Record<string, unknown>;
  /** Forwarded from another chat (shown as a small "Forwarded" label). */
  forwarded?: boolean;
  /** ISO timestamp set by the server once the sender edits the text. */
  editedAt?: string;
  reactions?: ReactionItem[];
  /** Deleted for everyone — rendered as a tombstone, not removed. */
  deleted?: boolean;
  replyTo?: {
    _id: string | number;
    text?: string;
    media?: MediaPayload;
    user: { _id: string | number; name?: string };
  };
}

export interface Anchor {
  pageX: number;
  pageY: number;
  w: number;
  h: number;
}

export interface ReactionSummary {
  key: string;
  label: string;
  count: number;
}

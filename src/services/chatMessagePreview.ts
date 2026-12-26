import { decodePollText } from './v2/pollWire';
import { chatInfoLine } from './chatInfoLineText';
import { wireLabel } from './visibleText';
import { parseGifText } from './v2/gifWire';
import { isPictureSticker } from './v2/stickerWire';
import type {
  BookingCardPayload,
  BookingCardStatus,
  DonationRequestPayload,
  DonationRequestType,
  MediaPayload,
  StoryReplyPayload,
} from '../components/types/chat';
import { normalizeChatUserId } from '../utils/chatUserId';
import { parseDocumentWire } from './v2/documentWire';

/** Last message row from chat list API — extend as backend adds fields. */
export type ApiLastMessageLike = {
  content?: string;
  createdAt?: string;
  created_at?: string;
  senderId?: string;
  messageType?: string;
  type?: string;
  kind?: string;
  /** seconds */
  duration?: number;
  durationSeconds?: number;
  talkingTime?: number;
  talkingTimeSeconds?: number;
  callDurationSeconds?: number;
  missed?: boolean;
  callKind?: 'audio' | 'video' | string;
  metadata?: Record<string, unknown>;
  /** HopeChat 2.0 typed-message plaintext meta (file name, contact name, ...). */
  meta?: Record<string, unknown>;
  deletedAt?: string | null;
  deleted_at?: string | null;
  deleted?: boolean;
  /** Present on a story-reply message — mirrors Hopenity web's `m.story`. */
  story?: {
    id?: string | number;
    type?: string;
    media_url?: string | null;
    thumbnail_url?: string | null;
    content?: string | null;
    expires_at?: string | null;
    user?: { name?: string; image?: string | null };
  } | null;
  storyId?: string | number | null;
};

export function formatSecondsToClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function numFromUnknown(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function durationSecondsFromMessage(m: ApiLastMessageLike): number | undefined {
  const meta = m.metadata ?? {};
  return (
    numFromUnknown(m.durationSeconds) ??
    numFromUnknown(m.callDurationSeconds) ??
    numFromUnknown(m.talkingTimeSeconds) ??
    numFromUnknown(m.talkingTime) ??
    numFromUnknown(m.duration) ??
    numFromUnknown(meta.talkingTime) ??
    numFromUnknown(meta.talkingTimeSeconds) ??
    numFromUnknown(meta.durationSeconds) ??
    numFromUnknown(meta.callDurationSeconds)
  );
}

/**
 * Hopenity's own messenger wire formats (see Hopenity MessageService.ts):
 *   __hopechat_post__:{"postId":"…","postDetails":"…",…}   — "Send message" on a post / ad
 *   __hopechat_media__:{"kind":"image"|"voice","url":"…"}
 * Shown raw they are a wall of JSON, so rewrite them into what HopeChat already
 * renders: the post link (→ PostCardPreview) or the media URL (→ photo/voice).
 */
const HOPENITY_POST_PREFIX = '__hopechat_post__:';
const HOPENITY_MEDIA_PREFIX = '__hopechat_media__:';

function parsePrefixedJson(text: string, prefix: string): Record<string, unknown> | null {
  const t = text.trim();
  if (!t.startsWith(prefix)) return null;
  try {
    const parsed = JSON.parse(t.slice(prefix.length));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function hopenityPostIdFromContent(text: string): string | null {
  const p = parsePrefixedJson(text, HOPENITY_POST_PREFIX);
  const id = String(p?.postId ?? '').trim();
  return id || null;
}

export function normalizeHopenityWireContent(text: string): string {
  if (!text || !text.trimStart().startsWith('__hopechat_')) return text;
  const postId = hopenityPostIdFromContent(text);
  if (postId) return `https://hopenity.com/post/${encodeURIComponent(postId)}`;
  const media = parsePrefixedJson(text, HOPENITY_MEDIA_PREFIX);
  const url = typeof media?.url === 'string' ? media.url.trim() : '';
  if (url) return url;
  return text;
}

/** Inbox / home list subtitle — matches WhatsApp-style call + voice lines when API sends types.
 * Backend: set `messageType`, durations, `missed`, `callKind` on `lastMessage`.
 */
export type ChatListPreviewContext = {
  isGroup?: boolean;
  /** Display name of whoever sent the last message (group chats only). */
  senderName?: string | null;
  /** The other person in a one-to-one chat, for lines such as "Raihan changed the theme". */
  peerName?: string | null;
};

/** First name only, capped so "Raihan: Photo" stays readable on one line. */
export function previewSenderFirstName(name: string | null | undefined): string {
  const first = String(name ?? '').trim().split(/\s+/)[0] ?? '';
  return first ? truncateForPreview(first, 14) : '';
}

function metaString(m: Record<string, unknown> | undefined, ...keys: string[]): string {
  if (!m) return '';
  for (const k of keys) {
    const v = m[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

/** Typed kinds and tombstones. Returns null when the row is an ordinary one. */
function typedKindPreview(last: ApiLastMessageLike, senderIsLocal: boolean): { text: string; noPrefix?: boolean } | null {
  if (last.deleted === true || last.deletedAt || last.deleted_at) {
    return { text: senderIsLocal ? 'You unsent a message' : 'Message deleted', noPrefix: true };
  }
  const t = String(last.messageType ?? last.type ?? last.kind ?? '').toLowerCase();
  if (t === 'system') {
    return { text: String(last.content ?? '').trim(), noPrefix: true };
  }
  const doc = parseDocumentWire(last.content);
  if (doc) return { text: `📎 File · ${truncateForPreview(doc.name, 40)}` };
  const meta = last.meta ?? last.metadata ?? {};
  switch (t) {
    case 'file': {
      const name = metaString(meta, 'name', 'fileName', 'filename');
      return { text: name ? `📎 File · ${truncateForPreview(name, 40)}` : '📎 File' };
    }
    case 'location':
      return { text: '📍 Location' };
    case 'location_live':
      return { text: '📍 Live location' };
    case 'contact': {
      const name = metaString(meta, 'name', 'displayName');
      return { text: name ? `👤 Contact · ${truncateForPreview(name, 40)}` : '👤 Contact' };
    }
    case 'sticker':
      return { text: 'Sticker' };
    case 'gif':
      return { text: 'GIF' };
    default:
      return null;
  }
}

/**
 * The server writes live-location endings as system lines with the sharer's
 * name ("Raihan Sarkar stopped sharing live location"). The list gets them
 * without a message type, so they were shown as "You: Raihan Sarkar stopped…".
 */
const LIVE_STOPPED = /^(.+) stopped sharing live location$/;
const LIVE_ENDED = /^(.+)'s live location ended$/;

function appLanguage(): 'en' | 'bn' {
  try {
    return require('./chatPrefs').getAppLanguage() === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

export function liveLocationSystemPreview(content: unknown, own: boolean, lang: 'en' | 'bn' = appLanguage()): string | null {
  if (typeof content !== 'string') return null;
  const text = content.trim();
  const stopped = LIVE_STOPPED.exec(text);
  if (stopped) {
    if (lang === 'bn') return own ? 'আপনি লাইভ লোকেশন শেয়ার করা বন্ধ করেছেন' : `${stopped[1]} লাইভ লোকেশন শেয়ার করা বন্ধ করেছেন`;
    return own ? 'You stopped sharing live location' : text;
  }
  const ended = LIVE_ENDED.exec(text);
  if (ended) {
    if (lang === 'bn') return own ? 'আপনার লাইভ লোকেশন শেষ হয়েছে' : `${ended[1]}-এর লাইভ লোকেশন শেষ হয়েছে`;
    return own ? 'Your live location ended' : text;
  }
  return null;
}

// The other lines the server writes itself. Each already names the person, so "You: Raihan pinned a message" said it twice.
const ACTOR_LINE = /^.+? (pinned a message|changed the theme|closed a poll|changed the group permissions|reset the invite link|joined via invite link|joined the group|left the call)$/;
const NEUTRAL_LINE = /^(?:Call ended|.+? is (?:now (?:an admin|the group owner)|no longer an admin))$/;

export function serverLinePreview(content: unknown, own: boolean): string | null {
  if (typeof content !== 'string') return null;
  const text = content.trim();
  if (NEUTRAL_LINE.test(text)) return text;
  const actor = ACTOR_LINE.exec(text);
  return actor ? (own ? `You ${actor[1]}` : text) : null;
}

/**
 * Chat-list subtitle. In a group, someone else's message gets their first name
 * ("Raihan: 📷 Sent a photo") and your own gets "You: ". System lines and
 * deleted-message tombstones never get a name.
 */
export function formatChatListPreview(
  last: ApiLastMessageLike,
  localUserId: string,
  ctx?: ChatListPreviewContext,
): string {
  const local0 = normalizeChatUserId(localUserId) || String(localUserId ?? '');
  const sender0 = last.senderId ?? (last as { sender_id?: string }).sender_id;
  const own = !!sender0 && normalizeChatUserId(sender0) === local0;
  const live = liveLocationSystemPreview(last.content, own);
  if (live) return live;
  const line = serverLinePreview(last.content, own);
  if (line) return line;
  const info = chatInfoLine(last.content, own, ctx?.senderName ? previewSenderFirstName(ctx.senderName) : ctx?.peerName, appLanguage());
  if (info) return info;
  const typed = typedKindPreview(last, own);
  if (typed) {
    if (typed.noPrefix) return typed.text;
    const body = typed.text;
    if (own) return `You: ${body}`;
    const first = ctx?.isGroup ? previewSenderFirstName(ctx.senderName) : '';
    return first ? `${first}: ${body}` : body;
  }
  const base = formatChatListPreviewBase(last, localUserId);
  if (!ctx?.isGroup || own || !base) return base;
  const first = previewSenderFirstName(ctx.senderName);
  // Call rows are about the call, not a person's message.
  if (!first || /^(📞|📹)/.test(base)) return base;
  return `${first}: ${base}`;
}

function formatChatListPreviewBase(
  last: ApiLastMessageLike,
  localUserId: string,
): string {
  const local = normalizeChatUserId(localUserId) || String(localUserId ?? '');
  // Some payloads (group rows) carry the snake_case key.
  const lastSender = last.senderId ?? (last as { sender_id?: string }).sender_id;
  const senderIsLocal =
    !!lastSender && normalizeChatUserId(lastSender) === local;

  const place = wireLabel(last.content);
  if (place) return `${senderIsLocal ? 'You: ' : ''}${place}`;

  // Polls: the question is inside the decrypted content. Never show the
  // server's "update HopeChat" text meant for old apps.
  if (typeof last.content === 'string') {
    const poll = decodePollText(last.content);
    if (poll) return `${senderIsLocal ? 'You: ' : ''}📊 ${poll.question}`;
    // The server writes "Missed call" rows from the caller's account. For the
    // caller it was a call nobody picked up.
    const missedRow = /^(📞|📹) Missed (voice|video) call$/.exec(last.content.trim());
    if (missedRow && senderIsLocal) return `${missedRow[1]} ${missedRow[2] === 'video' ? 'Video' : 'Voice'} call · No answer`;
    const sfx = ' (update HopeChat to view this message)';
    if (last.content.endsWith(sfx)) return `${senderIsLocal ? 'You: ' : ''}${last.content.slice(0, -sfx.length)}`;
  }

  const rawType = String(
    last.messageType ?? last.type ?? last.kind ?? '',
  ).toLowerCase();
  const meta = last.metadata ?? {};
  const metaType = String(
    (meta.messageType as string) ??
      (meta.type as string) ??
      (meta.kind as string) ??
      '',
  ).toLowerCase();
  const combined = `${rawType} ${metaType}`.trim();

  const missed =
    last.missed === true ||
    meta.missed === true ||
    combined.includes('missed');

  const durationSec = durationSecondsFromMessage(last);
  const durClock =
    durationSec != null && durationSec > 0
      ? formatSecondsToClock(durationSec)
      : null;

  const isVideo =
    combined.includes('video') ||
    last.callKind === 'video' ||
    meta.callKind === 'video';
  const isVoiceMsg =
    combined.includes('voice') ||
    combined.includes('audio_message') ||
    combined === 'voice';

  // Voice note (not a live call)
  if (isVoiceMsg && !combined.includes('call')) {
    const base = durClock ? `🎤 Voice message · ${durClock}` : '🎤 Voice message';
    return senderIsLocal ? `You: ${base}` : base;
  }

  if (combined.includes('donation_request') || rawType === 'donation_request') {
    const base = '💝 Donation request';
    return senderIsLocal ? `You: ${base}` : base;
  }

  // Story reply — the message row carries a nested `story` object. Content
  // may be empty (a reaction-only reply) or the actual typed reply text.
  if (last.story || last.storyId) {
    return senderIsLocal ? 'You: ↩️ Replied to a story' : '↩️ Replied to your story';
  }
  // Web-generated structured messages: content starts with "JSON:{...}"
  const contentStr = String(last.content ?? '').trimStart();
  if (hopenityPostIdFromContent(contentStr)) {
    const base = '📝 Shared a post';
    return senderIsLocal ? `You: ${base}` : base;
  }
  if (contentStr.startsWith('JSON:')) {
    try {
      const parsed = JSON.parse(contentStr.slice(5)) as Record<string, unknown>;
      const type = String(parsed.type ?? '').toLowerCase();
      if (type === 'donation_request') {
        const sub = String(parsed.requestType ?? parsed.subType ?? parsed.category ?? '').toLowerCase();
        const emoji = sub.includes('blood') ? '🩸' : sub.includes('food') ? '🍽️' : sub.includes('essential') || sub.includes('product') ? '📦' : '💝';
        const label = sub.includes('blood') ? 'Blood donation request' : sub.includes('food') ? 'Food donation request' : sub.includes('essential') || sub.includes('product') ? 'Essential request' : 'Donation request';
        const base = `${emoji} ${label}`;
        return senderIsLocal ? `You: ${base}` : base;
      }
    } catch { /* not valid JSON — fall through */ }
  }

  if (
    combined.includes('call') ||
    combined.includes('rtc') ||
    last.callKind != null
  ) {
    if (missed) {
      const label = isVideo ? '📹 Missed video call' : '📞 Missed voice call';
      return senderIsLocal ? `You: ${label}` : label;
    }
    const kindLabel = isVideo ? '📹 Video call' : '📞 Voice call';
    const line =
      durClock != null ? `${kindLabel} · ${durClock}` : `${kindLabel}`;
    return senderIsLocal ? `You: ${line}` : line;
  }

  // Fallback: plain text preview (length capped in caller)
  const trimmed = normalizeHopenityWireContent(String(last.content ?? '')).trim();
  if (!trimmed) {
    if (durClock) {
      const fallback = `🎤 ${durClock}`;
      return senderIsLocal ? `You: ${fallback}` : fallback;
    }
    return '';
  }
  if (/^https?:\/\/.+\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(trimmed)) {
    const label = '📷 Sent a photo';
    return senderIsLocal ? `You: ${label}` : label;
  }
  // Same extension list mapApiMessageToTimeline uses for the thread view, so a
  // video that renders correctly as a bubble there doesn't leak its raw CDN
  // URL here just because this regex was narrower.
  if (/^https?:\/\/.+\.(mp4|mov|m3u8|webm|mkv|avi|3gp|m4v)(\?|$)/i.test(trimmed)) {
    const label = '🎬 Sent a video';
    return senderIsLocal ? `You: ${label}` : label;
  }
  // Audio that wasn't tagged as a voice note via messageType/metadata (the
  // isVoiceMsg branch above) but is still an audio file by extension — same
  // gap that used to leak raw voice-note URLs before mapApiMessageToTimeline's
  // extension fallback was added for the thread view.
  if (/^https?:\/\/.+\.(m4a|mp3|aac|ogg|oga|opus|wav|amr|3ga|caf|weba|flac)(\?|$)/i.test(trimmed)) {
    const label = '🎧 Sent an audio';
    return senderIsLocal ? `You: ${label}` : label;
  }
  const base = truncateForPreview(trimmed, 140);
  return senderIsLocal ? `You: ${base}` : base;
}

/**
 * Truncate without splitting an emoji.
 *
 * `String.slice` counts UTF-16 code units. An emoji is a surrogate pair (2
 * units) and family/profession emoji are ZWJ sequences of many pairs, so a
 * plain slice can end on a lone surrogate — invalid UTF-16. That is what makes
 * a chat-list preview look "cut in half", and on some Android builds a lone
 * surrogate makes the whole run of text fail to render, which is why emoji
 * messages appeared blank on certain devices.
 *
 * Intl.Segmenter keeps whole grapheme clusters (so 👨‍👩‍👧‍👦 stays intact) where
 * available; the fallback iterates code points, which never splits a pair.
 */
export function truncateForPreview(text: string, max: number): string {
  if (text.length <= max) return text;

  const Segmenter = (
    Intl as unknown as { Segmenter?: new (l?: string, o?: object) => { segment(s: string): Iterable<{ segment: string }> } }
  ).Segmenter;

  const units: string[] = Segmenter
    ? Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(text), s => s.segment)
    : Array.from(text); // code points — still never splits a surrogate pair

  if (units.length <= max) return text;

  let out = '';
  for (const u of units) {
    // Keep room for the ellipsis.
    if (out.length + u.length > max - 1) break;
    out += u;
  }
  return `${out}…`;
}

export type ParsedApiMessage = {
  text: string;
  messageKind?:
    | 'call_log'
    | 'voice_note'
    | 'text'
    | 'donation_request'
    | 'booking_card'
    | 'story_reply'
    | 'system';
  donationRequest?: DonationRequestPayload;
  bookingCard?: BookingCardPayload;
  storyReply?: StoryReplyPayload;
  delivery?: {
    state: 'sent' | 'delivered' | 'read';
    readAt?: string;
  };
  media?: MediaPayload;
  /** HopeChat 2.0 typed message: raw `kind`, its small plaintext `meta`, and server `fallbackText`. */
  kind?: string;
  kindMeta?: Record<string, unknown>;
  poll?: { pollId: string; question: string; options: string[] };
  fallbackText?: string;
  forwarded?: boolean;
};

/** Typed kinds with a bubble renderer in ChatMessageBox (meta shapes: see typedMessageMeta). */
export const RENDERED_TYPED_KINDS = ['file', 'location', 'location_live', 'contact', 'sticker', 'gif'] as const;

/** Text shown as the bubble `text` / copy / reply quote for a typed message. */
export function typedKindLabel(kind: string, meta?: Record<string, unknown>): string {
  const m = meta ?? {};
  switch (kind) {
    case 'file': { const n = metaString(m, 'name', 'fileName', 'filename'); return n ? `📎 File · ${n}` : '📎 File'; }
    case 'location': return '📍 Location';
    case 'location_live': return '📍 Live location';
    case 'contact': { const n = metaString(m, 'name', 'displayName'); return n ? `👤 Contact · ${n}` : '👤 Contact'; }
    case 'sticker': return 'Sticker';
    case 'gif': return 'GIF';
    default: return '';
  }
}

/** Typed kinds (X-HopeChat-Kinds: 1). Remove a kind from this list when its renderer ships. */
const KINDS_WITHOUT_RENDERER: Record<string, string> = {
  poll: 'Poll',
  product_cards: 'Shared products',
  offer: 'Special offer',
  order_update: 'Order update',
  cart_request: 'Cart request',
  call_invite: 'Call invite',
};


/**
 * Booking / Hope Wish confirmation cards are sent as human-readable multi-line
 * text (see `formatBookingCardMessage`) so that web and older clients still
 * show something sensible. We parse that text back into a structured payload
 * to render a real card, and fall through to plain text if it doesn't match.
 */
export function parseBookingCardText(
  text: string,
): BookingCardPayload | null {
  const isWish = text.startsWith('\u{1F31F} HOPE WISH CONFIRMED');
  const isCall = text.startsWith('\u{1F4DE} CALL BOOKING CONFIRMED');
  if (!isWish && !isCall) return null;

  const grab = (re: RegExp): string | undefined => re.exec(text)?.[1]?.trim();

  const bookingId = Number(grab(/Booking #(\d+)/) ?? NaN);
  if (!Number.isFinite(bookingId)) return null;

  const rawStatus = (grab(/Status:\s*([A-Z_]+)/) ?? 'PENDING').toUpperCase();
  const known: BookingCardStatus[] = [
    'PENDING', 'CONFIRMED', 'IN_CALL', 'COMPLETED', 'CANCELLED', 'NO_SHOW',
  ];
  const status = (known as string[]).includes(rawStatus)
    ? (rawStatus as BookingCardStatus)
    : 'PENDING';

  const amountRaw = grab(/(?:Paid|Amount):\s*\$([\d.,]+)/);
  const amount = amountRaw ? Number(amountRaw.replace(/,/g, '')) : undefined;

  const durationRaw = grab(/Duration:\s*(\d+)\s*min/);

  return {
    bookingId,
    isHopeWish: isWish,
    peerName: grab(/(?:Creator|With):\s*(.+)/) ?? '',
    whenLabel: grab(/(?:Deliver by|Date):\s*(.+)/) ?? '',
    timeLabel: grab(/Time:\s*(.+)/),
    durationMinutes: durationRaw ? Number(durationRaw) : undefined,
    amount: Number.isFinite(amount) ? amount : undefined,
    status,
  };
}

/** Build inbox bubble text + flags from a raw API message row. */
export function mapApiMessageToTimeline(
  raw: Record<string, unknown>,
): ParsedApiMessage {
  const meta =
    (raw.metadata as Record<string, unknown> | undefined) ?? {};
  const messageText = normalizeHopenityWireContent(String(
    raw.content ?? raw.text ?? '',
  ));
  const rawType = String(
    raw.messageType ?? raw.type ?? raw.kind ?? meta.messageType ?? '',
  ).toLowerCase();
  const combined = `${rawType} ${
    String(meta.type ?? meta.kind ?? '')
  }`.trim();

  const missed =
    raw.missed === true ||
    meta.missed === true ||
    combined.includes('missed');

  const durationSec =
    numFromUnknown(raw.durationSeconds) ??
    numFromUnknown(raw.callDurationSeconds) ??
    numFromUnknown(raw.talkingTimeSeconds) ??
    numFromUnknown(raw.talkingTime) ??
    numFromUnknown(raw.duration) ??
    numFromUnknown(meta.talkingTimeSeconds) ??
    numFromUnknown(meta.durationSeconds);

  const durClock =
    durationSec != null && durationSec > 0
      ? formatSecondsToClock(durationSec)
      : null;

  const isVideo =
    combined.includes('video') ||
    raw.callKind === 'video' ||
    meta.callKind === 'video';
  const isCall =
    combined.includes('call') ||
    combined.includes('rtc') ||
    raw.callKind != null ||
    meta.callKind != null;

  /** Delivery / read pipeline — populate when backend sends receipts. */
  let delivery: ParsedApiMessage['delivery'] | undefined;
  // v2 sends `recipientRead` (the other person read it, and both share read receipts) next to
  // `read`, which is only whether the VIEWER read it. When it is there, it alone decides "Seen".
  const v2Receipt = typeof raw.recipientRead === 'boolean' ? raw.recipientRead : null;
  if (v2Receipt === true) {
    delivery = { state: 'read', readAt: String(raw.readAt ?? meta.readAt ?? '') };
  } else if (v2Receipt === false) {
    delivery = raw.deliveredAt || raw.delivered === true || raw.deliveryStatus === 'delivered' ? { state: 'delivered' } : undefined;
  } else if (
    raw.readAt ||
    raw.recipientRead === true ||
    raw.read === true ||
    meta.recipientRead === true ||
    meta.read === true
  ) {
    delivery = { state: 'read', readAt: String(raw.readAt ?? meta.readAt ?? '') };
  } else if (
    raw.deliveredAt ||
    raw.delivered === true ||
    raw.deliveryStatus === 'delivered' ||
    meta.delivered === true
  ) {
    delivery = { state: 'delivered' };
  } else if (raw.deliveryStatus === 'sent' || raw.status === 'sent') {
    delivery = { state: 'sent' };
  }

  function parseDonationRequestType(raw: string | undefined): DonationRequestType {
    const s = String(raw ?? '').toLowerCase();
    if (s.includes('blood')) return 'blood';
    if (s.includes('food')) return 'food';
    if (s.includes('essential')) return 'essential';
    if (s.includes('product')) return 'product';
    return 'general';
  }

  // Backend membership announcements ("X added Y", "X joined via invite link")
  // arrive with messageType "system" — render as a centered timeline row.
  if (rawType === 'system') {
    return { text: messageText, messageKind: 'system' };
  }

  // Poll: the decrypted content carries the question and options; the server
  // has only counts. Anything unreadable falls through to the fallback label.
  if (rawType === 'poll') {
    const pm = raw.meta && typeof raw.meta === 'object' ? (raw.meta as Record<string, unknown>) : {};
    const decoded = decodePollText(messageText);
    if (decoded && pm.pollId != null) {
      return {
        text: decoded.question,
        messageKind: 'text',
        poll: { pollId: String(pm.pollId), question: decoded.question, options: decoded.options },
        delivery,
      };
    }
  }

  // A document: its URL, name and size are inside the decrypted content.
  const doc = parseDocumentWire(messageText);
  if (doc) {
    const kindMeta = { url: doc.url, name: doc.name, size: doc.size, mime: doc.mime, wire: messageText.trim() };
    return {
      text: typedKindLabel('file', kindMeta),
      messageKind: 'text',
      kind: 'file',
      kindMeta,
      forwarded: raw.forwarded === true || raw.isForwarded === true ? true : undefined,
      delivery,
    };
  }

  const rawMetaObj = raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta) ? (raw.meta as Record<string, unknown>) : undefined;
  const forwarded = raw.forwarded === true || raw.isForwarded === true || rawMetaObj?.forwarded === true || meta.forwarded === true ? true : undefined;
  if ((RENDERED_TYPED_KINDS as readonly string[]).includes(rawType)) {
    return {
      // A live location keeps its (decrypted) content: the starting point and the share's key.
      text: rawType === 'location_live' && messageText ? messageText : typedKindLabel(rawType, rawMetaObj),
      messageKind: 'text',
      kind: rawType,
      kindMeta: rawMetaObj,
      forwarded,
      delivery,
    };
  }

  // HopeChat 2.0 typed kinds with no renderer yet: never blank, show the server fallback text.
  const kindLabel = KINDS_WITHOUT_RENDERER[rawType];
  if (kindLabel) {
    const fb = typeof raw.fallbackText === 'string' ? raw.fallbackText.trim() : '';
    const rawMeta = raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta) ? (raw.meta as Record<string, unknown>) : undefined;
    return {
      text: fb || kindLabel,
      messageKind: 'text',
      kind: rawType,
      kindMeta: rawMeta,
      fallbackText: fb || undefined,
      delivery,
    };
  }

  // Web-generated structured messages use content "JSON:{...}" with a plain text type.
  // Detect and parse them so the DonationRequestBubble renders instead of raw JSON.
  if (messageText.startsWith('JSON:')) {
    try {
      const parsed = JSON.parse(messageText.slice(5)) as Record<string, unknown>;
      const embType = String(parsed.type ?? '').toLowerCase();
      if (embType === 'donation_request') {
        const donationId = numFromUnknown(parsed.donationId) ?? 0;
        const postId = String(parsed.postId ?? '');
        const text = String(parsed.text ?? 'I am interested in this.');
        const requestType = parseDonationRequestType(
          String(parsed.requestType ?? parsed.subType ?? parsed.category ?? ''),
        );
        const rawEmbStatus = String(parsed.status ?? 'PENDING').toUpperCase();
        const embStatus: DonationRequestPayload['status'] =
          rawEmbStatus === 'ACCEPTED' || rawEmbStatus === 'REJECTED' ? rawEmbStatus : 'PENDING';
        return {
          text,
          messageKind: 'donation_request',
          donationRequest: { donationId, postId, status: embStatus, requestType },
          delivery,
        };
      }
    } catch { /* not valid JSON — fall through */ }
  }

  // Booking / Hope Wish confirmation cards (plain-text wire format).
  const bookingCard = parseBookingCardText(messageText);
  if (bookingCard) {
    return { text: messageText, messageKind: 'booking_card', bookingCard, delivery };
  }

  if (rawType === 'donation_request') {
    const donationId =
      numFromUnknown(raw.donationId) ??
      numFromUnknown((meta as Record<string, unknown>).donationId) ??
      0;
    const postId = String(
      raw.postId ?? (meta as Record<string, unknown>).postId ?? '',
    );
    const rawStatus = String(
      raw.status ?? (meta as Record<string, unknown>).status ?? 'PENDING',
    ).toUpperCase();
    const status: DonationRequestPayload['status'] =
      rawStatus === 'ACCEPTED' || rawStatus === 'REJECTED'
        ? rawStatus
        : 'PENDING';
    const requestType = parseDonationRequestType(
      String(raw.requestType ?? raw.subType ?? raw.category ?? meta.requestType ?? ''),
    );
    return {
      text: messageText || 'I am interested in this.',
      messageKind: 'donation_request',
      donationRequest: { donationId, postId, status, requestType },
      delivery,
    };
  }

  // Story reply — nested `story` object on the message row (same shape
  // Hopenity web's Messages.tsx reads as `m.story`). The typed reply text (if any)
  // stays in `text` so the bubble can show both the card and the caption.
  const rawStory = raw.story as ApiLastMessageLike['story'];
  if (rawStory) {
    const storyReply: StoryReplyPayload = {
      storyId: String(rawStory.id ?? raw.storyId ?? ''),
      type: String(rawStory.type ?? 'PHOTO'),
      mediaUrl: rawStory.media_url ?? null,
      thumbnailUrl: rawStory.thumbnail_url ?? null,
      content: rawStory.content ?? null,
      expiresAt: rawStory.expires_at ?? null,
      authorName: rawStory.user?.name,
      authorAvatarUrl: rawStory.user?.image ?? null,
    };
    return { text: messageText, messageKind: 'story_reply', storyReply, delivery };
  }

  if (isCall) {
    if (missed) {
      const label = isVideo ? '📹 Missed video call' : '📞 Missed voice call';
      return { text: label, messageKind: 'call_log', delivery };
    }
    const kindLabel = isVideo ? '📹 Video call' : '📞 Voice call';
    const text =
      durClock != null ? `${kindLabel} · ${durClock}` : kindLabel;
    return { text, messageKind: 'call_log', delivery };
  }

  // A voice note is recognised EITHER by its declared type OR by the file it
  // points at. Type alone was not enough: the send path stores voice notes with
  // a plain text type, so the message fell through every branch below — the
  // audio extension matches no image or video pattern — and rendered as the raw
  // CDN link. That is the "…m4a showing as a URL" bug: the player existed and
  // was simply never reached.
  const trimmedText = messageText.trim();
  const looksLikeAudioOnly =
    /^https?:\/\/.+\.(m4a|mp3|aac|ogg|oga|opus|wav|amr|3ga|caf|weba|flac)(\?|$)/i.test(
      trimmedText,
    );

  if (
    combined.includes('voice') ||
    combined.includes('audio') ||
    rawType === 'voice' ||
    looksLikeAudioOnly
  ) {
    const base = durClock
      ? `🎤 Voice message · ${durClock}`
      : '🎤 Voice message';
    if (trimmedText.match(/^https?:\/\//i)) {
      return {
        text: base,
        messageKind: 'voice_note',
        media: {
          type: 'voice',
          // AudioPlayer reads `remoteUri ?? url ?? localUri`; populate both so
          // it resolves regardless of which field a caller looks at.
          remoteUri: trimmedText,
          url: trimmedText,
          duration: durationSec ?? 0,
        },
        delivery,
      };
    }
    return { text: base, messageKind: 'voice_note', delivery };
  }

  // Kept as text: the bubble, quotes and lists read it themselves, and forwarding sends it on unchanged.
  if (parseGifText(messageText) || isPictureSticker(messageText)) return { text: messageText.trim(), messageKind: 'text', delivery, ...(forwarded ? { forwarded } : {}) };

  const looksLikeImageOnly =
    /^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(messageText.trim());
  if (looksLikeImageOnly) {
    return {
      text: '',
      media: {
        type: 'image',
        url: messageText.trim(),
        remoteUri: messageText.trim(),
      },
      messageKind: 'text',
      delivery,
    };
  }

  const looksLikeVideoOnly =
    /^https?:\/\/.+\.(mp4|mov|m3u8|webm|mkv|avi|3gp|m4v)(\?|$)/i.test(messageText.trim());
  if (looksLikeVideoOnly) {
    return {
      text: '',
      media: {
        type: 'video',
        url: messageText.trim(),
        remoteUri: messageText.trim(),
      },
      messageKind: 'text',
      delivery,
    };
  }

  return { text: messageText, messageKind: 'text', delivery, ...(forwarded ? { forwarded } : {}) };
}

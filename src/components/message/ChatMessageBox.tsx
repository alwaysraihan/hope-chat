import React, { useCallback, useEffect, useState } from 'react';
import {
  Dimensions,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { IMessage, MessageProps } from 'react-native-gifted-chat';
import FastImage from '@d11/react-native-fast-image';
import Video from 'react-native-video';
import RNFS from 'react-native-fs';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';

import ChatThreadIntroCard from './ChatThreadIntroCard';
import AudioPlayer from './AudioPlayer';
import { ProductCardPreview } from './ProductCardPreview';
import { PostCardPreview } from './PostCardPreview';
import { openHopenityPost } from '../../services/hopenityLinking';
import { findPostLink } from '../../utils/postLinks';
import { normalizeHopenityWireContent } from '../../services/chatMessagePreview';
import DonationRequestBubble from './DonationRequestBubble';
import BookingCardBubble from './BookingCardBubble';
import StoryReplyBubble from './StoryReplyBubble';
import MediaPreviewModal from './ImagePreviewModal';
import { ChatPhoto, ChatVideoStill } from './ChatMedia';
import { openEncryptedMedia, parseEncryptedMedia } from '../../services/e2ee/encryptedMedia';
import ReplyPreview from './ReplyPreview';
import Reaction, { useOpenMessageMenu } from './Reaction';
import FailedMessageRow from './v2/FailedMessageRow';
import { ExtendedMessage } from '../types/chat';
import { useInboxRowActions } from '../../context/InboxContext';
import { themedStyles, colorss } from '../../theme';
import { getAutoSavePhotos } from '../../services/chatPrefs';
import { Toast } from '../Toast';
import StickerView from '../stickers/StickerView';
import { parseSticker } from '../../services/v2/stickerWire';
import BigEmoji from '../expression/BigEmoji';
import { hasEmoji, splitEmoji, INLINE_EMOJI_SCALE } from '../../utils/emoji';
import { isBigEmoji, getExpressionPrefs } from '../../services/v2/expression';
import {
  claimAutoSave,
  hasAutoSaved,
  markAutoSaved,
  releaseAutoSave,
} from '../../services/autoSavedMedia';
import { useWindowDimensions } from 'react-native';

import { useAppTheme } from '../../context/ThemeContext';
import { splitMentions } from '../../utils/mentions';
import { splitPreviewIcon } from '../home/previewIcon';
import { CallIcon, callFromText, callVisual } from '../call/callVisual';
import { Ban, Phone, PhoneMissed, Video as VideoIcon } from 'lucide-react-native';
import { groupCallSystemText, parseGroupCallLine } from '../../utils/groupCallLine';

import { Dialog } from '../AppDialog';
import PollMessage from '../interactive/PollMessage';
import { LiveLocationBubble, LocationBubble, LocationRequestBubble } from '../location/LocationBubble';
import { isLocationRequest, parseLocationText } from '../../services/location/geo';
import { parseGifText } from '../../services/v2/gifWire';
import { liveChatRef } from '../../services/v2/interactive';
import { answerLocationRequest } from '../../services/location/answerRequest';
import UploadRing from './v2/UploadRing';
import { ContactBubble, DownloadPlaceholder, ForwardedLabel, StickerBubble } from './TypedBubbles';
import DocumentBubble from './v2/DocumentBubble';
import { parseDocumentWire } from '../../services/v2/documentWire';
import { useAutoDownload } from '../../services/v2/interactive';
import { useLanguage } from '../../context/LanguageContext';
import { isDecryptPlaceholder, localizeDecryptPlaceholder } from '../../services/e2ee/decryptState';
const CALL_LOG_TEXT = /^(📹|📞) (Missed )?(video|voice) call\b/i;

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * Bubble widths.
 *
 * `Dimensions.get('window')` is read ONCE at module load, so these constants are
 * a snapshot of whatever the window was at that instant. On a device where the
 * app starts before the window is measured, in split-screen, on a foldable, or
 * after a rotation, every bubble keeps sizing to a stale width — which is why
 * message text appeared cut off on some devices and not others.
 *
 * The constants remain as the initial value for the StyleSheet; the component
 * overrides them from useWindowDimensions() so the real width always wins.
 */
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const MAX_BUBBLE_WIDTH = SCREEN_WIDTH * 0.76;

// ─── Types ────────────────────────────────────────────────────────────────────

type ChatMessageBoxProps = {
  onPressReactions?: () => void;
  isGroup?: boolean;
  /** Called when the sender avatar/name is tapped in a group message. */
  onSenderPress?: (userId: string, name: string) => void;
  /** "Call back" on a call card; reaches the same handler as the header's call buttons. */
  onCallBack?: (kind: 'audio' | 'video') => void;
  /** Group with a call going on: who started it, and how to join from its card. */
  liveGroupCall?: { startedByName?: string | null; join: () => void } | null;
} & MessageProps<IMessage>;

// ─── Link helpers ─────────────────────────────────────────────────────────────

const URL_RE = /(https?:\/\/[^\s]+)/gi;
// The trailing segment is a product REFERENCE, not a tidy slug: a variant line
// carries composite ids that include characters outside [A-Za-z0-9_-] (and are
// percent-encoded in the URL). The old class silently truncated at the first
// such character, so the card looked up a product id that does not exist and
// rendered nothing — which is why sharing a product VARIANT showed an empty
// message. Take everything up to a path/query boundary and decode it.
/**
 * The same link, matched against the RAW MESSAGE TEXT so the reference may
 * contain spaces.
 *
 * Hoppi "slugs" are not slugs — the live catalogue contains values like
 * "Premium Combo Set" and "--". Shares build the URL from that value verbatim,
 * so the link genuinely has spaces in it, and `URL_RE` (which stops at the
 * first whitespace) handed the card just "…/product/Premium". That 404s, the
 * card renders nothing, and when the message is only the link the bubble came
 * out completely EMPTY — the "sharing a product shows nothing" report.
 *
 * The reference therefore runs to a query/fragment or end of line, and trailing
 * whitespace is trimmed back off.
 */
const HOPPI_PRODUCT_IN_TEXT_RE =
  /https?:\/\/(?:www\.)?hoppi\.live\/product\/([^\n\r?#]+)/i;

/** The product link in `text`, with its full (possibly space-bearing) ref. */
function findProductLink(
  text: string,
): { url: string; slug: string } | null {
  const m = text.match(HOPPI_PRODUCT_IN_TEXT_RE);
  if (!m?.[1]) return null;
  const ref = m[1].replace(/\s+$/, '');
  if (!ref) return null;
  let slug = ref;
  try {
    slug = decodeURIComponent(ref);
  } catch {
    /* already decoded */
  }
  return { url: m[0].replace(/\s+$/, ''), slug };
}
// Only a link that IS a post link, not one that merely carries it (see findPostLink).
function extractPostId(url: string): string | null {
  const link = findPostLink(url);
  return link && !link.before ? link.postId : null;
}

function isHopenityUrl(url: string): boolean {
  return /hopenity\.com|hoppi\.live/i.test(url);
}

/**
 * Route a hopenity.com / hoppi.live link into the Hopenity app.
 *
 * Both platforms go through the `hopenity://` custom scheme, which Hopenity
 * registers on iOS (CFBundleURLSchemes) and Android (intent-filter), and which
 * Hope Chat declares under LSApplicationQueriesSchemes so canOpenURL sees it.
 *
 * iOS deliberately does NOT trust the HTTPS URL: Universal Links only fire when
 * the domain serves a valid apple-app-site-association, and canOpenURL can't
 * detect the failure because Safari claims every http(s) URL — so a broken AASA
 * sends the link to the browser with no fallback.
 *
 * The host must survive the rewrite: Hopenity dispatches hoppi links by
 * `host === 'hoppi.live'`, so mapping them onto hopenity.com drops /product/
 * and /seller/ into a branch with no such routes and the tap silently no-ops.
 */
function openHopenityDeepOrWeb(url: string): void {
  const deepLink = url
    .replace(/^https?:\/\/(www\.)?hopenity\.com/, 'hopenity://hopenity.com')
    .replace(/^https?:\/\/(www\.)?hoppi\.live/, 'hopenity://hoppi.live');
  Linking.canOpenURL(deepLink)
    .then(ok => Linking.openURL(ok ? deepLink : url))
    .catch(() => Linking.openURL(url).catch(() => {}));
}

function handleLinkPress(url: string): void {
  if (isHopenityUrl(url)) {
    openHopenityDeepOrWeb(url);
    return;
  }
  Dialog.alert(
    'Open link?',
    url.length > 80 ? url.slice(0, 80) + '…' : url,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open', onPress: () => Linking.openURL(url).catch(() => {}) },
    ],
  );
}

/** Splits text into plain segments and URL segments for inline link rendering. */
/**
 * Does this text use a complex (shaped) script?
 *
 * Bengali, Devanagari and their neighbours render as CLUSTERS: conjuncts and
 * matras are positioned by the shaper relative to the base glyph rather than
 * laid out one box at a time. Two of the bubble's text styles fight that:
 *
 *   letterSpacing          Android inserts space between glyph clusters, which
 *                          desynchronises measured width from drawn width. The
 *                          last word then measures as "does not fit" when it
 *                          does, and is dropped — the message appears cut off.
 *   includeFontPadding:false
 *                          strips the ascent/descent room the matras occupy, so
 *                          the marks above and below the line get clipped.
 *
 * Both were added for LATIN text (tighter tracking, and emoji that Android drew
 * taller than their line box). They are wrong for Bengali, which is why the same
 * string renders fully in the inbox row — that style sets neither — and comes
 * out truncated in the bubble.
 *
 * Range covers Devanagari through Sinhala, plus Thai/Myanmar/Khmer, which shape
 * the same way.
 */
const COMPLEX_SCRIPT_RE =
  /[\u0900-\u0DFF\u0E00-\u0E7F\u1000-\u109F\u1780-\u17FF]/;

function hasComplexScript(text: string): boolean {
  return COMPLEX_SCRIPT_RE.test(text);
}

function parseTextWithLinks(text: string): Array<{ text: string; isLink: boolean; url?: string }> {
  const parts: Array<{ text: string; isLink: boolean; url?: string }> = [];
  let last = 0;
  let match: RegExpExecArray | null;
  URL_RE.lastIndex = 0;
  while ((match = URL_RE.exec(text)) !== null) {
    if (match.index > last) {
      parts.push({ text: text.slice(last, match.index), isLink: false });
    }
    parts.push({ text: match[0], isLink: true, url: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    parts.push({ text: text.slice(last), isLink: false });
  }
  return parts.length > 0 ? parts : [{ text, isLink: false }];
}

/** Emoji inside a sentence, a touch larger than the words so they don't look tiny. */
function withBigInlineEmoji(text: string, key: string): React.ReactNode {
  return splitEmoji(text).map((run, i) =>
    run.emoji ? (
      <Text key={`${key}-e${i}`} style={styles.inlineEmoji}>
        {run.text}
      </Text>
    ) : (
      run.text
    ),
  );
}

// ─── Download helper ──────────────────────────────────────────────────────────

async function writeMediaToGallery(
  remoteUrl: string,
  type: 'image' | 'video',
): Promise<void> {
  const ext = type === 'video' ? 'mp4' : 'jpg';
  const destPath = `${
    RNFS.CachesDirectoryPath
  }/hopechat_dl_${Date.now()}.${ext}`;
  if (parseEncryptedMedia(remoteUrl)) await RNFS.copyFile(await openEncryptedMedia(remoteUrl), destPath);
  else await RNFS.downloadFile({ fromUrl: remoteUrl, toFile: destPath }).promise;
  await CameraRoll.saveAsset(destPath, {
    type: type === 'video' ? 'video' : 'photo',
  });
}

/** Manual "Save to gallery" — user-initiated, so it reports what it did. */
async function downloadMediaToGallery(
  remoteUrl: string,
  type: 'image' | 'video',
): Promise<void> {
  Toast.loading('Saving to gallery…');
  try {
    await writeMediaToGallery(remoteUrl, type);
    Toast.success('Saved to gallery!');
  } catch {
    Toast.error('Could not save. Please try again.');
  }
}

/**
 * KILL SWITCH — auto-save is turned OFF for now.
 *
 * The feature is disabled at the point of ACTION, not by hiding the setting: the
 * toggle still reads and writes the user's preference, so nothing is lost and
 * re-enabling is a one-line change here. Nothing downloads or writes to the
 * gallery while this is true.
 *
 * The correctness work below (save-once bookkeeping, silent operation, the
 * effect instead of a render-time call) stays in place and is what should be
 * re-enabled — do NOT restore the old render-time download.
 */
const AUTO_SAVE_DISABLED = true;

/**
 * Auto-save — runs on its own, so it is SILENT and happens at most once per
 * image. No toast, no duplicate gallery entries, no re-download on re-render.
 */
async function autoSaveMediaOnce(
  remoteUrl: string,
  type: 'image' | 'video',
): Promise<void> {
  if (hasAutoSaved(remoteUrl) || !claimAutoSave(remoteUrl)) return;
  try {
    await writeMediaToGallery(remoteUrl, type);
    markAutoSaved(remoteUrl);
  } catch {
    // Leave it unmarked so a later attempt can retry — but the in-flight guard
    // and the render-effect below keep that from becoming a hot loop.
  } finally {
    releaseAutoSave(remoteUrl);
  }
}

/** A photo or video bubble: tap opens it, long-press opens the message menu (reply, forward, save, unsend). */
function MediaTouchable(props: React.ComponentProps<typeof TouchableOpacity>) {
  const openMenu = useOpenMessageMenu();
  return <TouchableOpacity {...props} onLongPress={openMenu ?? undefined} delayLongPress={350} activeOpacity={0.92} />;
}

// ─── Component ────────────────────────────────────────────────────────────────

/** Message ids the user tapped to download while auto-download was off. */
const forcedMedia = new Set<string>();

function ChatMessageBoxImpl(props: ChatMessageBoxProps) {
  const { currentMessage, position, onPressReactions, isGroup, onSenderPress } = props;
  const { handlePressReplyPreview, handleDelete, handleReply, conversationId, isOldChat } = useInboxRowActions();
  const msg = currentMessage as ExtendedMessage;
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<'image' | 'video'>('image');
  // A sender photo that fails to load shows their initial, never an empty circle.
  const [avatarFailedUri, setAvatarFailedUri] = useState<string | null>(null);
  const { isDark, colors, overPicture } = useAppTheme();
  // Loose text over a wallpaper sits on a soft pill, so it reads on any picture.
  const pill = overPicture ? { backgroundColor: colors.glass, borderRadius: 10, overflow: 'hidden' as const } : null;
  const { lang } = useLanguage();
  // Data saver: photos and videos from others wait for a tap when auto-download is off.
  const autoPhoto = useAutoDownload('photo');
  const autoVideo = useAutoDownload('video');
  const autoFile = useAutoDownload('file');
  const autoVoice = useAutoDownload('voice');
  // Tapped-to-download items stay downloaded across remounts (scroll / reopen).
  const forcedKey = String((msg as { _id?: string | number })._id ?? '');
  const [mediaForced, setMediaForcedState] = useState(() => forcedMedia.has(forcedKey));
  const setMediaForced = useCallback((v: boolean) => {
    if (v && forcedKey) forcedMedia.add(forcedKey);
    setMediaForcedState(v);
  }, [forcedKey]);
  // Modals mount on first use (not per row up front) and then STAY mounted, so
  // their close animation still plays.
  const [previewEverOpened, setPreviewEverOpened] = useState(false);
  const openPreview = useCallback((url: string, type: 'image' | 'video') => {
    setPreviewEverOpened(true);
    setPreviewType(type);
    setPreviewUrl(url);
  }, []);

  if (msg.threadIntro) {
    const introFirst =
      (msg.threadIntro.peerName ?? '').trim().split(/\s+/)[0] || 'Friend';
    return (
      <View
        style={{ width: SCREEN_WIDTH, alignSelf: 'center', marginBottom: 6 }}
      >
        <ChatThreadIntroCard
          messagesExist={props.nextMessage != null}
          peerName={msg.threadIntro.peerName}
          subtitle={msg.threadIntro.subtitle}
          avatarUrl={msg.threadIntro.avatarUrl}
          prompt={
            msg.text || `Say hi to your new Hopenity friend, ${introFirst}.`
          }
        />
      </View>
    );
  }

  const media = msg?.media;
  const isOwn = position === 'right';

  // Live window width — see the note on MAX_BUBBLE_WIDTH above.
  const { width: windowWidth } = useWindowDimensions();
  const liveBubbleMax = windowWidth * 0.76;
  const bubbleWidthStyle = { maxWidth: liveBubbleMax };
  /**
   * A bubble with a quoted reply gets an EXACT width. Sized to content, Android
   * measured the quote (and the message under it) at one width and laid it out
   * at a narrower one once `alignSelf: stretch` + minWidth settled, so the text
   * got more lines than its measured height — the quote was cut off and the
   * reply text below it was clipped by the bubble.
   */
  const replyBubbleWidthStyle = { width: liveBubbleMax, maxWidth: liveBubbleMax };

  /**
   * Auto-save incoming photos.
   *
   * This used to run in the render body, so EVERY re-render of the message
   * (scroll, reaction, typing indicator, any parent state change) kicked off a
   * fresh download — which is why opening a chat downloaded the same images over
   * and over and buried the screen in toasts. An effect keyed on the URL runs it
   * once per image; `autoSaveMediaOnce` then makes it idempotent across mounts,
   * app restarts, and concurrent renders.
   */
  const autoSaveUri =
    media?.type === 'image'
      ? media.url ?? media.remoteUri ?? media.localUri ?? ''
      : '';
  const canAutoSave = !!autoSaveUri && !isOwn && !media?.uploading && autoPhoto;
  useEffect(() => {
    if (AUTO_SAVE_DISABLED) return;
    if (!canAutoSave || !getAutoSavePhotos()) return;
    void autoSaveMediaOnce(autoSaveUri, 'image');
  }, [autoSaveUri, canAutoSave]);

  const replyTo = msg?.replyTo;
  const hasReply = !!replyTo;

  const isGroupIncoming = !!isGroup && !isOwn;
  const senderName = isGroupIncoming ? msg.user?.name ?? '' : '';
  const senderAvatar =
    isGroupIncoming && typeof msg.user?.avatar === 'string'
      ? (msg.user.avatar as string)
      : null;
  const senderUserId = isGroupIncoming ? String(msg.user?._id ?? '') : '';
  // Run grouping (prototype .bq .f/.m/.l): consecutive messages from one
  // sender share a run; inner corners tighten to 6px.
  const sameRun = (other?: IMessage | null) =>
    !!other &&
    !(other as ExtendedMessage).threadIntro &&
    (other as ExtendedMessage).messageKind !== 'system' &&
    String(other.user?._id ?? '') === String(msg.user?._id ?? '') &&
    new Date(other.createdAt as Date).toDateString() ===
      new Date(msg.createdAt as Date).toDateString();
  const joinsOlder = sameRun(props.previousMessage as IMessage | undefined);
  const joinsNewer = sameRun(props.nextMessage as IMessage | undefined);
  const isRunFirst = !joinsOlder;
  const isRunLast = !joinsNewer;

  const SenderHeader =
    isGroupIncoming && senderName && isRunFirst ? (
      <TouchableOpacity
        style={styles.senderRow}
        onPress={() => onSenderPress?.(senderUserId, senderName)}
        activeOpacity={onSenderPress ? 0.6 : 1}
        disabled={!onSenderPress}
      >
        <Text style={[styles.senderName, { color: colors.textSecondary }, pill, pill && { paddingHorizontal: 7 }]} numberOfLines={1}>
          {senderName}
        </Text>
      </TouchableOpacity>
    ) : null;

  // Avatar sits beside the LAST message of a group run; other rows keep the
  // same gutter so bubbles line up.
  const AvatarBeside =
    isGroupIncoming && senderName && isRunLast ? (
      <TouchableOpacity
        style={styles.avatarBeside}
        onPress={() => onSenderPress?.(senderUserId, senderName)}
        activeOpacity={onSenderPress ? 0.6 : 1}
        disabled={!onSenderPress}
      >
        {senderAvatar && avatarFailedUri !== senderAvatar ? (
          <FastImage
            source={{ uri: senderAvatar }}
            style={styles.senderAvatar}
            onError={() => setAvatarFailedUri(senderAvatar)}
          />
        ) : (
          <View style={styles.senderAvatarPlaceholder}>
            <Text style={styles.senderAvatarInitial}>
              {senderName.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    ) : null;

  const leftAlign = isGroupIncoming ? styles.alignLeftGroup : styles.alignLeft;
  // Tight spacing inside a run, looser between runs.
  const runGap = { marginTop: joinsOlder ? 0 : 6, marginBottom: 0 };
  const cornerStyle = isOwn
    ? {
        borderTopRightRadius: joinsOlder ? 6 : 20,
        borderBottomRightRadius: joinsNewer ? 6 : 20,
      }
    : {
        borderTopLeftRadius: joinsOlder ? 6 : 20,
        borderBottomLeftRadius: joinsNewer ? 6 : 20,
      };

  const reactionProps = {
    currentMessage: msg,
    position: position as 'left' | 'right',
    onPressReactions,
    showMeta: isRunLast,
    // Latest outgoing message only: nothing newer in the thread. GiftedChat
    // passes `{}` (not null) as nextMessage for the newest row, so check _id.
    showSeen: isOwn && !(props.nextMessage as IMessage | undefined)?._id,
  };

  const handleReplyPreviewPress = useCallback(
    () => replyTo && handlePressReplyPreview(replyTo._id),
    [replyTo, handlePressReplyPreview],
  );

  const ReplySnippet = hasReply ? (
    <ReplyPreview
      replyTo={replyTo!}
      isOwn={isOwn}
      onPress={handleReplyPreviewPress}
      style={styles.replyStretch}
    />
  ) : null;

  // ── Poll (text from the encrypted message, counts from the server) ─────────
  if (msg.poll) {
    return (
      <Reaction {...reactionProps}>
        <View style={[styles.column, bubbleWidthStyle, isOwn ? styles.alignRight : leftAlign, runGap]}>
          {SenderHeader}
          {AvatarBeside}
          {msg.forwarded ? <ForwardedLabel /> : null}
          <PollMessage pollId={msg.poll.pollId} question={msg.poll.question} options={msg.poll.options} width={liveBubbleMax} />
        </View>
      </Reaction>
    );
  }

  // ── System (membership announcements: "X added Y") ────────────────────────

  if (msg.messageKind === 'system') {
    return (
      <View style={[styles.systemRow, pill, pill && { paddingVertical: 3 }]}>
        <Text style={[styles.systemText, { color: overPicture ? colors.textSecondary : isDark ? '#9aa0a6' : '#8e8e93' }]}>
          {msg.text}
        </Text>
      </View>
    );
  }

  // ── Group call events: a card for "started", a centered line for the rest ──
  const groupCall = isGroup && !msg.deleted ? parseGroupCallLine(normalizeHopenityWireContent(msg.text ?? '')) : null;
  if (groupCall && groupCall.kind !== 'started') {
    return (
      <View style={[styles.systemRow, pill, pill && { paddingVertical: 3 }]}>
        <Text style={[styles.systemText, { color: overPicture ? colors.textSecondary : isDark ? '#9aa0a6' : '#8e8e93' }]}>
          {groupCallSystemText(groupCall, isOwn, lang === 'bn' ? 'bn' : 'en')}
        </Text>
      </View>
    );
  }
  if (groupCall?.kind === 'started') {
    const live = props.liveGroupCall;
    // "Join" only on the card of the call that is going on now (same starter, recent).
    const ageMs = Date.now() - new Date(msg.createdAt as Date).getTime();
    const canJoin =
      !!live &&
      ageMs < 12 * 60 * 60 * 1000 &&
      (!live.startedByName || live.startedByName.trim() === groupCall.name);
    const CardIcon = groupCall.video ? VideoIcon : Phone;
    const tone = colors.primary;
    const accent = isDark ? colors.primary : colors.primaryStrong;
    const title = groupCall.video
      ? lang === 'bn' ? 'ভিডিও কল' : 'Video call'
      : lang === 'bn' ? 'ভয়েস কল' : 'Voice call';
    const subtitle = groupCallSystemText(groupCall, isOwn, lang === 'bn' ? 'bn' : 'en');
    return (
      <Reaction {...reactionProps}>
        <View style={[styles.column, bubbleWidthStyle, isOwn ? styles.alignRight : leftAlign, runGap]}>
          {SenderHeader}
          {AvatarBeside}
          <View style={[styles.callCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <View style={styles.callCardTop} accessible accessibilityLabel={`${title}, ${subtitle}`}>
              <View style={[styles.callIcon, { backgroundColor: 'rgba(255,78,140,0.14)' }]}>
                <CardIcon size={20} strokeWidth={2.2} color={tone} accessible={false} />
              </View>
              <View style={styles.callCardText}>
                <Text style={[styles.callTitle, { color: colors.textPrimary }]} maxFontSizeMultiplier={1.3}>
                  {title}
                </Text>
                <Text style={[styles.callSub, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.3} numberOfLines={2}>
                  {canJoin ? (lang === 'bn' ? `${subtitle} · চলছে` : `${subtitle} · Ongoing`) : subtitle}
                </Text>
              </View>
            </View>
            {canJoin ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={groupCall.video ? 'Join video call' : 'Join voice call'}
                onPress={() => live?.join()}
                style={({ pressed }) => [
                  styles.callBack,
                  { borderTopColor: colors.border },
                  pressed && { backgroundColor: colors.surface2 },
                ]}
              >
                <CardIcon size={17} strokeWidth={2.2} color={accent} accessible={false} />
                <Text style={[styles.callBackText, { color: accent }]}>{lang === 'bn' ? 'যোগ দিন' : 'Join'}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Reaction>
    );
  }

  // ── Deleted for everyone: tombstone, no reactions / replies / media ────────

  if (msg.deleted) {
    return (
      <View
        style={[
          styles.column,
          bubbleWidthStyle,
          isOwn ? styles.alignRight : leftAlign,
          runGap,
          // Pills have no joined corners, so back-to-back ones need a small gap.
          joinsOlder ? { marginTop: 4 } : null,
        ]}
      >
        {/* A quiet pill, not a bubble: the message is gone, only the fact
            that it was there stays. Long-press removes even that, for you. */}
        <TouchableOpacity
          activeOpacity={0.8}
          delayLongPress={350}
          onLongPress={() => handleDelete(msg as IMessage)}
          accessibilityRole="text"
          accessibilityLabel={isOwn ? 'You unsent a message' : 'This message was deleted'}
          accessibilityHint="Long press to remove it from your view"
          style={[
            styles.deletedPill,
            {
              backgroundColor: isDark ? 'rgba(11,11,15,0.72)' : 'rgba(255,255,255,0.78)',
              borderColor: colors.border,
            },
          ]}
        >
          <Ban size={15} strokeWidth={2} color={colors.textSecondary} accessible={false} />
          <Text style={[styles.deletedText, { color: colors.textSecondary }]}>
            {isOwn ? 'You unsent a message' : 'This message was deleted'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Donation request ───────────────────────────────────────────────────────

  if (msg.messageKind === 'donation_request') {
    return (
      <Reaction {...reactionProps}>
        <DonationRequestBubble message={msg} isOwn={isOwn} />
      </Reaction>
    );
  }

  // ── Booking / Hope Wish confirmation ──────────────────────────────────────

  if (msg.messageKind === 'booking_card' && msg.bookingCard) {
    return (
      <Reaction {...reactionProps}>
        <BookingCardBubble booking={msg.bookingCard} isOwn={isOwn} />
      </Reaction>
    );
  }

  // ── Story reply ─────────────────────────────────────────────────────────

  if (msg.messageKind === 'story_reply' && msg.storyReply) {
    return (
      <Reaction {...reactionProps}>
        <StoryReplyBubble
          story={msg.storyReply}
          caption={msg.text?.trim() || undefined}
          isOwn={isOwn}
        />
      </Reaction>
    );
  }

  // ── Typed kinds: file, location, contact, sticker, GIF ────────────────────

  const place = !msg.kind && !media ? parseLocationText(msg.text) : null;
  // The older one-to-one chats have no message kinds: the text alone says it is live.
  const oldLive = !!place?.live && isOldChat;
  const locationRequest = !msg.kind && !media && isLocationRequest(msg.text);
  // Text that was decrypted late is still the raw wire: show it as the document it is.
  const lateDocument = msg.kind ? null : parseDocumentWire(msg.text);
  const typedKind = lateDocument ? 'file' : msg.kind;
  const gif = !msg.kind && !media ? parseGifText(msg.text) : null;
  if (place || locationRequest || gif || (typedKind && ['file', 'location', 'location_live', 'contact', 'sticker', 'gif'].includes(typedKind))) {
    const km: Record<string, any> | undefined = lateDocument ?? msg.kindMeta;
    const who = senderName || String(msg.user?.name ?? '') || 'Someone';
    const lat = typeof km?.lat === 'number' ? km.lat : typeof km?.latitude === 'number' ? km.latitude : undefined;
    const lng = typeof km?.lng === 'number' ? km.lng : typeof km?.longitude === 'number' ? km.longitude : undefined;
    const coords = lat != null && lng != null ? { lat, lng } : undefined;
    const bare = !!gif || msg.kind === 'sticker' || msg.kind === 'gif';
    return (
      <Reaction {...reactionProps}>
        <View style={[styles.column, bubbleWidthStyle, isOwn ? styles.alignRight : leftAlign, runGap]}>
          {SenderHeader}
          {AvatarBeside}
          {msg.forwarded && !bare ? <ForwardedLabel /> : null}
          {ReplySnippet && !bare ? (
            <View style={[styles.replyWrap, isOwn ? styles.replyOwn : styles.replyOther]}>{ReplySnippet}</View>
          ) : null}
          {typedKind === 'file' ? (
            <DocumentBubble meta={km} isOwn={isOwn} autoDownload={autoFile} messageId={String(msg._id)} />
          ) : null}
          {msg.kind === 'contact' ? <ContactBubble meta={km} isOwn={isOwn} /> : null}
          {bare ? <StickerBubble meta={gif ?? km} isGif={!!gif || msg.kind === 'gif'} isOwn={isOwn} autoDownload={autoPhoto} /> : null}
          {(place && !oldLive) || msg.kind === 'location' ? (
            <LocationBubble isOwn={isOwn} coords={place ?? coords ?? null} label={place?.name ?? (typeof km?.label === 'string' ? km.label : undefined)} />
          ) : null}
          {locationRequest ? (
            <LocationRequestBubble
              isOwn={isOwn}
              name={who.split(' ')[0]!}
              onAnswer={isOwn || !conversationId ? undefined : () => { handleReply(msg as IMessage); answerLocationRequest(String(conversationId)); }}
            />
          ) : null}
          {msg.kind === 'location_live' || oldLive ? (
            <LiveLocationBubble isOwn={isOwn} chatId={liveChatRef(String(conversationId ?? ''), isOldChat)} messageId={String(msg._id)} text={String(msg.text ?? '')} meta={km} />
          ) : null}
          {msg.failed ? <FailedMessageRow message={msg as IMessage} /> : null}
        </View>
      </Reaction>
    );
  }

  // ── Voice ──────────────────────────────────────────────────────────────────

  if (media?.type === 'voice') {
    const audioUri = media.remoteUri ?? media.url ?? media.localUri ?? '';
    return (
      <Reaction {...reactionProps}>
        <View
          style={[styles.column, bubbleWidthStyle, isOwn ? styles.alignRight : leftAlign, runGap]}
        >
          {SenderHeader}
          {AvatarBeside}
          {ReplySnippet && (
            <View
              style={[
                styles.replyWrap,
                isOwn ? styles.replyOwn : styles.replyOther,
              ]}
            >
              {ReplySnippet}
            </View>
          )}
          {!isOwn && !autoVoice && !mediaForced && !media.localUri ? (
            <DownloadPlaceholder label="Voice message" sizeBytes={media.size} height="auto" onPress={() => setMediaForced(true)} />
          ) : (
          <AudioPlayer
            audioPath={audioUri}
            duration={media.duration ?? 0}
            remoteUri={media.remoteUri}
            uploading={media.uploading}
            createdAt={msg.createdAt as Date}
            isOwn={isOwn}
            seed={String(msg._id)}
          />
          )}
        </View>
      </Reaction>
    );
  }

  // ── Image ──────────────────────────────────────────────────────────────────

  if (media?.type === 'image') {
    const imageUri = media.url ?? media.remoteUri ?? media.localUri ?? '';
    return (
      <Reaction {...reactionProps} onSaveMedia={imageUri && !media.uploading ? () => void downloadMediaToGallery(imageUri, 'image') : undefined}>
        <View
          style={[styles.column, bubbleWidthStyle, isOwn ? styles.alignRight : leftAlign, runGap]}
        >
          {SenderHeader}
          {AvatarBeside}
          {ReplySnippet && (
            <View
              style={[
                styles.replyWrap,
                isOwn ? styles.replyOwn : styles.replyOther,
              ]}
            >
              {ReplySnippet}
            </View>
          )}
          {msg.forwarded ? <ForwardedLabel /> : null}
          {!isOwn && !autoPhoto && !mediaForced && !media.localUri ? (
            <DownloadPlaceholder label="Photo" sizeBytes={media.size} onPress={() => setMediaForced(true)} />
          ) : (
          <MediaTouchable
            accessibilityRole="imagebutton"
            accessibilityLabel="Photo"
            onPress={() =>
              !media.uploading && imageUri && openPreview(imageUri, 'image')
            }
          >
            <ChatPhoto link={imageUri} style={styles.mediaBubble} />
            {media.uploading && (
              <View style={styles.overlay}>
                <UploadRing messageId={String(msg._id)} />
              </View>
            )}
            {media.error && (
              <View style={[styles.overlay, styles.overlayError]}>
                <Text style={styles.overlayText}>Upload failed</Text>
              </View>
            )}
          </MediaTouchable>
          )}
        </View>
        {previewEverOpened ? (

          <MediaPreviewModal
          visible={previewUrl !== null && previewType === 'image'}
          mediaUrl={previewUrl}
          mediaType="image"
          onClose={() => setPreviewUrl(null)}
        />

        ) : null}
      </Reaction>
    );
  }

  // ── Video ──────────────────────────────────────────────────────────────────

  if (media?.type === 'video') {
    const videoUri = media.url ?? media.remoteUri ?? media.localUri ?? '';
    const thumbUri = media.thumbnail ?? undefined;
    return (
      <Reaction {...reactionProps} onSaveMedia={videoUri && !media.uploading ? () => void downloadMediaToGallery(videoUri, 'video') : undefined}>
        <View
          style={[styles.column, bubbleWidthStyle, isOwn ? styles.alignRight : leftAlign, runGap]}
        >
          {SenderHeader}
          {AvatarBeside}
          {msg.forwarded ? <ForwardedLabel /> : null}
          {!isOwn && !autoVideo && !mediaForced && !media.localUri ? (
            <DownloadPlaceholder label="Video" sizeBytes={media.size} onPress={() => setMediaForced(true)} />
          ) : (
          <MediaTouchable
            style={styles.mediaWrapper}
            onPress={() =>
              !media.uploading && videoUri && openPreview(videoUri, 'video')
            }
          >
            {thumbUri ? (
              <FastImage
                source={{ uri: thumbUri }}
                style={styles.mediaBubble}
                resizeMode={FastImage.resizeMode.cover}
              />
            ) : (
              <ChatVideoStill link={videoUri} style={styles.mediaBubble} />
            )}
            {/* The play button only once it can play: under the upload ring the two overlapped. */}
            {!media.uploading ? (
              <View style={styles.videoPlayOverlay}>
                <View style={styles.playCircle}>
                  <Text style={styles.playTriangle}>▶</Text>
                </View>
              </View>
            ) : null}
            {media.uploading && (
              <View style={styles.overlay}>
                <UploadRing messageId={String(msg._id)} />
              </View>
            )}
          </MediaTouchable>
          )}
          {previewEverOpened ? (

            <MediaPreviewModal
            visible={previewUrl !== null && previewType === 'video'}
            mediaUrl={previewUrl}
            mediaType="video"
            onClose={() => setPreviewUrl(null)}
          />

          ) : null}
        </View>
      </Reaction>
    );
  }

  // ── Text ───────────────────────────────────────────────────────────────────
  const textBg = isOwn ? colors.bubbleOut : colors.surface;
  const textColor = isOwn ? '#fff' : colors.textPrimary;

  // Detect the first hoppi.live product URL in the message for a preview card.
  // Messages cached before the wire-format decoder existed still hold raw JSON.
  const rawText = normalizeHopenityWireContent(msg?.text ?? '');
  // Call logs arrive as "📹 Missed video call": draw a vector icon instead of the emoji.
  // callOutcomeBus also sends them as plain text ("📹 Video call · No answer").
  const isCallLogText =
    msg?.messageKind === 'call_log' || CALL_LOG_TEXT.test(rawText);
  const callLog = isCallLogText ? splitPreviewIcon(rawText) : null;
  const CallLogIcon =
    callLog?.icon === 'callMissed' ? PhoneMissed : callLog?.icon === 'video' ? VideoIcon : callLog?.icon === 'call' ? Phone : null;
  // A message this device cannot open: say so in the reader's language, styled
  // as a notice rather than as something the sender wrote.
  const isLockNotice = isDecryptPlaceholder(rawText);
  const bodyText = CallLogIcon && callLog
    ? callLog.text
    : isLockNotice
      ? localizeDecryptPlaceholder(rawText, lang)
      : rawText;
  const allUrls = rawText.match(URL_RE) ?? [];
  // Matched against the raw text, not the whitespace-split URL list, so a
  // reference containing spaces survives intact.
  const productLink = findProductLink(rawText);
  const productUrl = productLink?.url ?? null;
  const productSlug = productLink?.slug ?? null;
  // When the message is nothing but the product link, the card already says
  // everything the URL would — showing both stacks a long unreadable URL on it.
  const postUrl = allUrls.find(u => extractPostId(u) != null) ?? null;
  const postId = postUrl ? extractPostId(postUrl) : null;
  // When the message is nothing but the link, the card already says everything
  // the URL would — showing both stacks a long unreadable URL on it.
  const hideUrlText =
    (productSlug != null && rawText.trim() === productUrl) ||
    (postId != null && rawText.trim() === postUrl);

  // ── Call log: a card, not a sentence ──────────────────────────────────────
  // "Voice call · 2:31" → title "Voice call", detail "2:31".
  if (CallLogIcon && callLog) {
    let [callTitle, ...rest] = callLog.text.split(' · ');
    let detail = rest.join(' · ');
    // The server writes "Missed voice call" from the caller's account. For the
    // caller it was a call nobody picked up, not one they missed.
    const callerSide = isOwn && /^missed\b/i.test(callTitle);
    if (callerSide) {
      callTitle = callTitle.replace(/^missed\s+/i, '').replace(/^./, ch => ch.toUpperCase());
      detail = 'No answer';
    }
    const missed = !callerSide && (callLog.icon === 'callMissed' || /^missed\b/i.test(callTitle));
    const video = /video/i.test(callLog.text);
    const visual = callFromText(rawText, isOwn) ?? {
      outcome: missed ? ('missed' as const) : isOwn ? ('outgoing' as const) : ('incoming' as const),
      media: video ? ('video' as const) : ('audio' as const),
    };
    // Icon and colour per outcome, the same as in Alerts and Calls.
    const tone = callVisual(visual.outcome, visual.media, isDark).color;
    const tint = `${tone}22`;
    const subtitle = !detail
      ? ''
      : /^\d+:\d{2}(:\d{2})?$/.test(detail)
        ? `Lasted ${detail}`
        : detail;
    const accent = isDark ? colors.primary : colors.primaryStrong;
    const BackIcon = video ? VideoIcon : Phone;
    return (
      <Reaction {...reactionProps}>
        <View
          style={[styles.column, bubbleWidthStyle, isOwn ? styles.alignRight : leftAlign, runGap]}
        >
          {SenderHeader}
          {AvatarBeside}
          <View
            style={[styles.callCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}
          >
            <View
              style={styles.callCardTop}
              accessible
              accessibilityLabel={[callTitle, subtitle].filter(Boolean).join(', ')}
            >
              <View style={[styles.callIcon, { backgroundColor: tint }]}>
                <CallIcon {...visual} size={20} strokeWidth={2.2} isDark={isDark} />
              </View>
              <View style={styles.callCardText}>
                <Text
                  style={[styles.callTitle, { color: missed ? colors.error : colors.textPrimary }]}
                  maxFontSizeMultiplier={1.3}
                >
                  {callTitle}
                </Text>
                {subtitle ? (
                  <Text
                    style={[styles.callSub, { color: colors.textSecondary }]}
                    maxFontSizeMultiplier={1.3}
                  >
                    {subtitle}
                  </Text>
                ) : null}
              </View>
            </View>
            {props.onCallBack ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={video ? 'Video call back' : 'Call back'}
                onPress={() => props.onCallBack?.(video ? 'video' : 'audio')}
                style={({ pressed }) => [
                  styles.callBack,
                  { borderTopColor: colors.border },
                  pressed && { backgroundColor: colors.surface2 },
                ]}
              >
                <BackIcon size={17} strokeWidth={2.2} color={accent} accessible={false} />
                <Text style={[styles.callBackText, { color: accent }]}>Call back</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Reaction>
    );
  }

  // One to three emoji on their own: shown large, no bubble (when the setting is on).
  const sticker = !isCallLogText && !!parseSticker(rawText);
  if (sticker || (!isCallLogText && isBigEmoji(rawText) && getExpressionPrefs().bigEmoji)) {
    return (
      <Reaction {...reactionProps}>
        <View style={[styles.column, isOwn ? styles.alignRight : leftAlign, runGap]}>
          {SenderHeader}
          {AvatarBeside}
          {msg.forwarded ? <ForwardedLabel /> : null}
          {ReplySnippet ? (
            <View style={[styles.replyWrap, isOwn ? styles.replyOwn : styles.replyOther]}>{ReplySnippet}</View>
          ) : null}
          {sticker ? (
            <View accessible accessibilityLabel={`Sticker: ${rawText.trim()}`}><StickerView text={rawText.trim()} size={150} /></View>
          ) : (
            <BigEmoji text={rawText} mine={isOwn} />
          )}
        </View>
      </Reaction>
    );
  }

  return (
    <Reaction {...reactionProps}>
      <View
        style={[styles.column, bubbleWidthStyle, isOwn ? styles.alignRight : leftAlign, runGap]}
      >
        {SenderHeader}
          {AvatarBeside}
        <View
          style={[
            styles.textBubble,
            hasReply ? replyBubbleWidthStyle : bubbleWidthStyle,
            isOwn ? styles.textBubbleRight : styles.textBubbleLeft,
            cornerStyle,
            { backgroundColor: textBg },
            msg.failed && styles.dimmed,
          ]}
        >
          {msg.forwarded ? <ForwardedLabel light={isOwn} /> : null}
          {ReplySnippet}
          {hideUrlText ? null : (
            <View style={CallLogIcon ? styles.callLogRow : undefined}>
            {CallLogIcon ? (
              <CallLogIcon
                size={16}
                strokeWidth={2}
                color={textColor}
                accessible={false}
              />
            ) : null}
            <Text
              // Caps how far the OS "larger text" / "bold text" accessibility
              // settings can scale this — those are what caused the text-cutoff
              // reports specifically on Samsung/OnePlus (One UI's default font
              // + a system-wide bold override both change glyph metrics without
              // Yoga's cached layout accounting for it). 1.3x keeps some
              // accessibility headroom without letting the mismatch reach the
              // point of clipping against the fixed lineHeight below.
              maxFontSizeMultiplier={1.3}
              style={[
                styles.messageText,
                // Let the shaper do its job for Bengali & co. — see
                // hasComplexScript.
                // Room for the slightly larger inline emoji.
                hasEmoji(bodyText) ? styles.messageTextEmoji : null,
                hasComplexScript(rawText) ? styles.messageTextComplex : null,
                { color: textColor },
                msg.messageKind === 'call_log' ? styles.callLogText : null,
                isLockNotice ? styles.lockNoticeText : null,
              ]}
            >
              {parseTextWithLinks(bodyText).map((seg, i) =>
                seg.isLink ? (
                  <Text
                    key={i}
                    style={styles.linkText}
                    onPress={() => handleLinkPress(seg.url!)}
                  >
                    {seg.text}
                  </Text>
                ) : isGroup ? (
                  splitMentions(seg.text).map((part, j) =>
                    part.mention ? (
                      <Text key={`${i}-${j}`} style={styles.mentionText}>
                        {part.text}
                      </Text>
                    ) : (
                      withBigInlineEmoji(part.text, `${i}-${j}`)
                    ),
                  )
                ) : (
                  withBigInlineEmoji(seg.text, String(i))
                ),
              )}
            </Text>
            </View>
          )}
          {postId ? (
            <PostCardPreview
              postId={postId}
              url={postUrl!}
              isDark={isDark}
              onPress={() => void openHopenityPost(postId).catch(() => undefined)}
            />
          ) : null}
          {productSlug ? (
            <ProductCardPreview
              slug={productSlug}
              isOwn={isOwn}
              isDark={isDark}
              onPress={() => handleLinkPress(productUrl!)}
            />
          ) : null}
        </View>
        {msg.failed ? <FailedMessageRow message={msg as IMessage} /> : null}
      </View>
    </Reaction>
  );
}

/**
 * One of these renders per row in a chat thread — without memoization, ANY
 * unrelated state change in the screen (typing indicator, a poll tick, the
 * retro-decrypt sweep resolving one other message, a reaction on a different
 * bubble) re-renders every bubble currently on screen, which is exactly the
 * "chat feels slow/laggy" complaint on longer threads and weaker devices.
 *
 * `currentMessage`/`previousMessage`/`nextMessage` keep stable object identity
 * for any message that hasn't actually changed (confirmed across the mapping
 * code in InboxContext — untouched rows are returned as the same reference,
 * not a new object), so comparing those by reference is the fast path that
 * skips the vast majority of re-renders. `onPressReactions`/`onSenderPress` are
 * deliberately NOT compared: GiftedChat's renderMessage recreates them as new
 * closures on every call regardless of whether this row changed, so comparing
 * them would defeat the memoization entirely without ever meaning something
 * behaviorally different.
 */
/**
 * A row reads only run grouping and `_id` from its neighbours. At the ends of the
 * thread GiftedChat passes a new `{}` on every render, and the intro card is
 * rebuilt whenever the thread changes; neither is a change for the row.
 */
function sameNeighbor(a?: IMessage, b?: IMessage): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if ((a as ExtendedMessage).threadIntro && (b as ExtendedMessage).threadIntro) return true;
  return a._id == null && b._id == null;
}

function areEqual(prev: ChatMessageBoxProps, next: ChatMessageBoxProps): boolean {
  return (
    prev.currentMessage === next.currentMessage &&
    sameNeighbor(prev.previousMessage, next.previousMessage) &&
    sameNeighbor(prev.nextMessage, next.nextMessage) &&
    prev.position === next.position &&
    prev.isGroup === next.isGroup &&
    // Changes only when a group call starts or ends: call cards gain or lose "Join".
    prev.liveGroupCall === next.liveGroupCall
  );
}

const ChatMessageBox = React.memo(ChatMessageBoxImpl, areEqual);
export default ChatMessageBox;

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = themedStyles(() => StyleSheet.create({
  alignLeft: { alignSelf: 'flex-start', marginLeft: 12 },
  alignLeftGroup: { alignSelf: 'flex-start', marginLeft: 46 },
  avatarBeside: { position: 'absolute', left: -34, bottom: 0 },
  alignRight: { alignSelf: 'flex-end', marginRight: 12 },
  systemRow: {
    alignSelf: 'center',
    maxWidth: SCREEN_WIDTH * 0.8,
    marginVertical: 8,
    paddingHorizontal: 12,
  },
  systemText: {
    fontSize: 12,
    textAlign: 'center',
  },
  mediaWrapper: { maxWidth: MAX_BUBBLE_WIDTH, marginVertical: 2 },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  senderAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  senderAvatarPlaceholder: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colorss.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  senderAvatarInitial: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  senderName: {
    fontSize: 12,
    fontWeight: '600',
    color: colorss.textSecondary,
    maxWidth: MAX_BUBBLE_WIDTH - 30,
    marginLeft: 4,
  },
  column: {
    maxWidth: MAX_BUBBLE_WIDTH,
    marginVertical: 1,
    flexDirection: 'column',
    gap: 3,
  },
  replyWrap: { borderRadius: 10 },
  replyOwn: { backgroundColor: 'rgba(255,255,255,0.2)' },
  replyOther: { backgroundColor: 'rgba(0,0,0,0.06)' },
  replyStretch: { alignSelf: 'stretch', marginBottom: 0 },
  textBubble: {
    maxWidth: MAX_BUBBLE_WIDTH,
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingTop: 7,
    paddingBottom: 8,
    flexDirection: 'column',
    // Must be allowed to shrink, or the bubble refuses to narrow for wrapped
    // text and the content is cut at the edge.
    flexShrink: 1,
  },
  textBubbleLeft: { alignSelf: 'flex-start' },
  textBubbleRight: { alignSelf: 'flex-end' },
  messageText: {
    fontSize: 15.5,
    // Emoji glyphs are drawn taller than the text they sit in. At lineHeight 20
    // for a 14.5 font, Android clipped them — they rendered blank or sliced,
    // which is why emoji "did not show" on some devices and were fine on others
    // (it depends on the system emoji font's metrics).
    lineHeight: 22,
    // Samsung/OnePlus/Oppo ship a custom One UI / ColorOS system font by
    // default, whose glyph metrics differ enough from stock Android that Yoga's
    // layout pass (measured against the OEM font) and the native text renderer
    // (which can substitute differently once "Bold text" accessibility is on)
    // disagree — the mismatch is what clipped message text on those devices
    // specifically. Pinning the generic Android alias sidesteps the OEM
    // substitution entirely; it still falls through the system's normal script
    // fallback chain for non-Latin text, so Bengali etc. keep shaping correctly.
    fontFamily: Platform.OS === 'android' ? 'sans-serif' : undefined,
    letterSpacing: 0.1,
    // Was flexShrink: 0, which stops the Text shrinking inside the bubble's
    // maxWidth — so long messages were clipped instead of wrapping. That is the
    // "message kete ase" (text cut off) report. flexWrap is a View-only style
    // and did nothing here.
    flexShrink: 1,
    // Android adds asymmetric padding from font metrics that compounds the
    // clipping above; the explicit lineHeight already controls spacing.
    includeFontPadding: false,
  },
  /**
   * Overrides for shaped scripts. `lineHeight` is deliberately left to the font:
   * a fixed 22 is too tight for Bengali's stacked matras once the font's own
   * padding is restored.
   */
  messageTextEmoji: { lineHeight: 23 },
  inlineEmoji: { fontSize: 15.5 * INLINE_EMOJI_SCALE },
  messageTextComplex: {
    letterSpacing: 0,
    includeFontPadding: true,
    lineHeight: undefined,
  },
  callLogText: { fontStyle: 'italic', fontSize: 14 },
  lockNoticeText: { fontStyle: 'italic', opacity: 0.75 },
  deletedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  deletedText: { fontSize: 14.5, lineHeight: 19 },
  callCard: {
    width: 232,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  callCardTop: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  callIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callCardText: { flex: 1 },
  callTitle: { fontSize: 15.5, fontWeight: '700', lineHeight: 20 },
  callSub: { fontSize: 13, lineHeight: 18, marginTop: 1 },
  callBack: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  callBackText: { fontSize: 15, fontWeight: '700' },
  callLogRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dimmed: { opacity: 0.55 },
  linkText: { textDecorationLine: 'underline', opacity: 0.85 },
  mentionText: { fontWeight: '700' },
  mediaBubble: {
    width: 210,
    height: 210,
    borderRadius: 14,
    backgroundColor: colorss.backgroundDeep,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayError: { backgroundColor: `${colorss.error}B3` },
  overlayText: {
    color: colorss.white,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  videoPlayOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
  },
  playCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  playTriangle: { color: colorss.white, fontSize: 20, marginLeft: 3 },
}));

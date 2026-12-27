/**
 * What a banner may show for a readable message body. Several messages travel
 * as a wire format (a media URL, a location with its live-position key, poll or
 * share JSON); none of those belong on a lock screen. Pure, and ported to Swift
 * in NotificationService.previewText: keep the two in step.
 */
import { parseEncryptedMedia } from '../e2ee/mediaLink';
import { decodePollText } from '../v2/pollWire';
import { DOCUMENT_HOSTS, parseDocumentWire } from '../v2/documentWire';

const HOPENITY_POST = '__hopechat_post__:';
const HOPENITY_MEDIA = '__hopechat_media__:';
const PHOTO = '📷 Photo';
const VIDEO = '🎬 Video';
const VOICE = '🎤 Voice message';
const ATTACHMENT = '📎 Attachment';

const STICKER = /^https:\/\/cdn\.hopenity\.com\/stickers\/[^\s?#]+\?sticker=[a-z]+$/;

const MEDIA_BY_EXTENSION: [RegExp, string][] = [
  [/\.(jpe?g|png|webp|heic)$/i, PHOTO],
  [/\.gif$/i, 'GIF'],
  [/\.(mp4|mov|m3u8|webm|mkv|avi|3gp|m4v)$/i, VIDEO],
  // The app records voice notes as .m4a.
  [/\.m4a$/i, VOICE],
  [/\.(mp3|aac|ogg|oga|opus|wav|amr|3ga|caf|weba|flac)$/i, '🎧 Audio'],
];

/** A message that is nothing but a media or CDN link. Other links stay as typed. */
function mediaLabel(text: string): string | null {
  const m = /^https?:\/\/([^/\s?#]+)([^\s?#]*)(?:[?#]\S*)?$/i.exec(text);
  if (!m) return null;
  if (STICKER.test(text)) return 'Sticker';
  // An encrypted file names its type after the `#` instead.
  const path = parseEncryptedMedia(text) ? text : m[2]!;
  for (const [pattern, label] of MEDIA_BY_EXTENSION) if (pattern.test(path)) return label;
  return DOCUMENT_HOSTS.includes(m[1]!.toLowerCase()) ? ATTACHMENT : null;
}

/**
 * "Location", "Live location" or "Location request"; null for anything else. No emoji: the notification
 * shows the app's own pin. Coordinates and the `#k=` live-position key are never shown.
 */
export const placeLabel = (body: string): string | null =>
  /^📍 (?:(Live location|Location): https:\/\/maps\.apple\.com\/|(Location request): )/.exec(body.trim())?.slice(1).find(Boolean) ?? null;

export function notificationPreviewText(body: string): string {
  const text = body.trim();
  if (!text) return body;

  const place = placeLabel(text);
  if (place) return place;

  const doc = parseDocumentWire(text);
  if (doc) return `📎 ${doc.name}`;

  const poll = decodePollText(text);
  if (poll) return `📊 ${poll.question}`;

  if (text.startsWith(HOPENITY_POST)) return '📝 Shared a post';
  if (text.startsWith(HOPENITY_MEDIA)) {
    if (/"kind"\s*:\s*"image"/.test(text)) return PHOTO;
    return /"kind"\s*:\s*"voice"/.test(text) ? VOICE : ATTACHMENT;
  }
  if (text.startsWith('JSON:')) {
    return /"type"\s*:\s*"donation_request"/i.test(text) ? '💝 Donation request' : 'New message';
  }

  return mediaLabel(text) ?? body;
}

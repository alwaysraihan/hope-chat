import { hopenityProfileUrl } from '../utils/peerProfile';

/** What my QR code holds: my public profile link, so a plain phone camera opens something useful too. */
export const myQrLink = (userId: string | null | undefined): string | null =>
  userId === 'me' ? null : hopenityProfileUrl(userId);

export type QrTarget = { kind: 'person'; id: string } | { kind: 'group'; code: string };

const PERSON = /^https?:\/\/(?:www\.)?hopenity\.com\/user\/([^/?#\s]+)\/?(?:[?#].*)?$/i;
const GROUP = /^https?:\/\/(?:www\.)?(?:hopechat\.chat|hopenity\.com)\/group\/join\/([^/?#\s]+)\/?(?:[?#].*)?$/i;

/** Only our own person and group links. Any other code is never opened. */
export function readQr(text: string | null | undefined): QrTarget | null {
  const value = String(text ?? '').trim();
  try {
    const person = value.match(PERSON);
    if (person) return { kind: 'person', id: decodeURIComponent(person[1]) };
    const group = value.match(GROUP);
    if (group) return { kind: 'group', code: decodeURIComponent(group[1]) };
  } catch {
    // broken % sequence
  }
  return null;
}

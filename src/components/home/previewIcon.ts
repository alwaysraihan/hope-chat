/**
 * The chat preview text built by services/chatMessagePreview.ts starts with an
 * emoji ("📞 Voice call · 1:11"). The 2.0 list shows a small vector icon in its
 * place, so this splits the leading emoji off and says which icon to draw.
 */
export type PreviewIconKey =
  | 'voice'
  | 'audio'
  | 'call'
  | 'callMissed'
  | 'video'
  | 'photo'
  | 'post'
  | 'donation'
  | 'blood'
  | 'food'
  | 'package'
  | 'reply'
  | 'deleted'
  | 'booking';

const EMOJI_TO_ICON: Record<string, PreviewIconKey> = {
  '🎤': 'voice',
  '🎧': 'audio',
  '📞': 'call',
  '📹': 'video',
  '📷': 'photo',
  '🎬': 'video',
  '📝': 'post',
  '💝': 'donation',
  '🩸': 'blood',
  '🍽️': 'food',
  '🍽': 'food',
  '📦': 'package',
  '↩️': 'reply',
  '↩': 'reply',
};

const DELETED_RE = /^(this )?message (has been|was) (deleted|unsent)\.?$/i;

/** "You: " is the only prefix the preview builder puts before the emoji. */
const YOU_PREFIX = 'You: ';

/**
 * Splits the leading kind-emoji off a preview. `prefix` is kept separately
 * ("You: ") so the row can draw "You: [icon] Replied to a story".
 */
export function splitPreviewIcon(preview: string): { icon: PreviewIconKey | null; text: string; prefix: string } {
  if (!preview) return { icon: null, text: '', prefix: '' };
  const prefix = preview.startsWith(YOU_PREFIX) ? YOU_PREFIX : '';
  const rest = preview.slice(prefix.length);
  // Booking messages start with a fixed header ("📞 CALL BOOKING CONFIRMED") that older
  // apps parse, even while the booking is still waiting for approval. The list says
  // what happened instead; the card in the thread shows the live status.
  const bk = /^(?:\u{1F4DE} CALL BOOKING|\u{1F31F} HOPE WISH) CONFIRMED/u.exec(rest);
  if (bk) {
    return { icon: 'booking', text: rest.includes('HOPE WISH') ? 'Booked a Hope Wish' : 'Booked a call', prefix };
  }
  // The server's tombstone text, said the way the thread says it.
  if (DELETED_RE.test(rest.trim())) {
    return { icon: 'deleted', text: prefix ? 'You unsent a message' : 'Message deleted', prefix: '' };
  }
  for (const emoji of Object.keys(EMOJI_TO_ICON)) {
    if (rest.startsWith(emoji)) {
      const text = rest.slice(emoji.length).replace(/^\uFE0F/, '').trimStart();
      let icon = EMOJI_TO_ICON[emoji];
      if ((icon === 'call' || icon === 'video') && /^missed/i.test(text)) icon = 'callMissed';
      return { icon, text, prefix };
    }
  }
  return { icon: null, text: preview, prefix: '' };
}

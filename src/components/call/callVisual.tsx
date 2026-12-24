/**
 * One place that says how each kind of call looks: icon and colour for missed,
 * cancelled, declined, no answer, incoming and outgoing, voice and video.
 */
import React from 'react';
import { View } from 'react-native';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CircleAlert,
  Clock,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Video,
  VideoOff,
  X,
} from 'lucide-react-native';

export type CallOutcome = 'missed' | 'cancelled' | 'declined' | 'noAnswer' | 'incoming' | 'outgoing';
export type CallMedia = 'audio' | 'video';

type IconType = React.ComponentType<any>;

const COLORS: Record<CallOutcome, { light: string; dark: string }> = {
  missed: { light: '#D3122B', dark: '#FF6B7A' },
  cancelled: { light: '#6B7280', dark: '#A1A1AA' },
  declined: { light: '#C2410C', dark: '#FB923C' },
  noAnswer: { light: '#A16207', dark: '#FACC15' },
  incoming: { light: '#14895C', dark: '#1FB37A' },
  outgoing: { light: '#FF4E8C', dark: '#FF4E8C' },
};

/** `badge` is a small corner mark, for outcomes lucide has no icon of their own for. */
const ICONS: Record<CallMedia, Record<CallOutcome, { Icon: IconType; badge?: IconType }>> = {
  audio: {
    missed: { Icon: PhoneMissed },
    cancelled: { Icon: Phone, badge: X },
    declined: { Icon: PhoneOff },
    noAnswer: { Icon: Phone, badge: Clock },
    incoming: { Icon: PhoneIncoming },
    outgoing: { Icon: PhoneOutgoing },
  },
  video: {
    missed: { Icon: Video, badge: CircleAlert },
    cancelled: { Icon: Video, badge: X },
    declined: { Icon: VideoOff },
    noAnswer: { Icon: Video, badge: Clock },
    incoming: { Icon: Video, badge: ArrowDownLeft },
    outgoing: { Icon: Video, badge: ArrowUpRight },
  },
};

export function callVisual(outcome: CallOutcome, media: CallMedia, isDark: boolean) {
  return { ...ICONS[media][outcome], color: COLORS[outcome][isDark ? 'dark' : 'light'] };
}

const CALL_TEXT = /^(?:(?:📞|📹)\s*)?(missed )?(voice|video|audio) call\b(.*)$/i;

/**
 * Reads a call line ("📞 Voice call · 1:11", "Missed video call"). `own` is true
 * when the signed-in person is the caller. Null when the text is not a call.
 */
export function callFromText(text: string, own: boolean): { outcome: CallOutcome; media: CallMedia } | null {
  const m = CALL_TEXT.exec(text.trim());
  if (!m) return null;
  const media: CallMedia = m[2]!.toLowerCase() === 'video' ? 'video' : 'audio';
  const rest = m[3] ?? '';
  let outcome: CallOutcome;
  // The server writes "Missed" from the caller's account: for them nobody answered.
  if (m[1]) outcome = own ? 'noAnswer' : 'missed';
  else if (/declined/i.test(rest)) outcome = 'declined';
  else if (/cancell?ed/i.test(rest)) outcome = 'cancelled';
  else if (/no answer/i.test(rest)) outcome = 'noAnswer';
  else outcome = own ? 'outgoing' : 'incoming';
  return { outcome, media };
}

/** A call-history row's outcome. `status` is the server's word when it sent one. */
export function callOutcomeOfRecord(c: {
  missed: boolean;
  direction: 'incoming' | 'outgoing';
  status?: string;
}): CallOutcome {
  if (c.status === 'declined') return 'declined';
  if (c.status === 'cancelled' || c.status === 'canceled') return 'cancelled';
  if (c.missed) return 'missed';
  if (c.direction === 'outgoing' && (c.status === 'no_answer' || c.status === 'missed')) return 'noAnswer';
  return c.direction;
}

export function callOutcomeLabel(
  outcome: CallOutcome,
  media: CallMedia,
  t: {
    call_missed: string;
    call_cancelled: string;
    call_declined: string;
    call_no_answer: string;
    call_incoming: string;
    call_outgoing: string;
    call_video_word: string;
  },
): string {
  const base = {
    missed: t.call_missed,
    cancelled: t.call_cancelled,
    declined: t.call_declined,
    noAnswer: t.call_no_answer,
    incoming: t.call_incoming,
    outgoing: t.call_outgoing,
  }[outcome];
  return media === 'video' ? `${base} · ${t.call_video_word}` : base;
}

/** The missed-call alert the server sends as "*Name* missed call". Null for anything else. */
export function parseMissedCallAlert(text: string): { name: string; media: CallMedia } | null {
  const m = /^\*?(.+?)\*? missed (video |voice |audio )?call$/i.exec(text.trim());
  return m ? { name: m[1]!, media: /video/i.test(m[2] ?? '') ? 'video' : 'audio' } : null;
}

export function CallIcon({
  outcome,
  media,
  size,
  color,
  isDark,
  strokeWidth = 2,
}: {
  outcome: CallOutcome;
  media: CallMedia;
  size: number;
  /** Overrides the outcome colour. */
  color?: string;
  isDark: boolean;
  strokeWidth?: number;
}) {
  const v = callVisual(outcome, media, isDark);
  const tint = color ?? v.color;
  const { Icon, badge: Badge } = v;
  if (!Badge) return <Icon size={size} color={tint} strokeWidth={strokeWidth} accessible={false} />;
  return (
    <View style={{ width: size, height: size }}>
      <Icon size={size * 0.86} color={tint} strokeWidth={strokeWidth} style={{ marginTop: size * 0.14 }} accessible={false} />
      <View style={{ position: 'absolute', top: -size * 0.12, right: -size * 0.12 }}>
        <Badge size={size * 0.52} color={tint} strokeWidth={3} accessible={false} />
      </View>
    </View>
  );
}
